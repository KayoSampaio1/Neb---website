CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL CHECK (role IN ('secretaria', 'professor', 'aluno', 'admin')),
  first_access_code TEXT UNIQUE,
  first_access BOOLEAN NOT NULL DEFAULT TRUE,
  first_access_expires_at TIMESTAMPTZ,
  first_access_attempts INTEGER NOT NULL DEFAULT 0 CHECK (first_access_attempts >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_access_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_access_attempts INTEGER NOT NULL DEFAULT 0;
UPDATE users SET first_access_expires_at = COALESCE(first_access_expires_at, created_at + INTERVAL '24 hours') WHERE first_access = TRUE;

CREATE INDEX IF NOT EXISTS users_first_access_code_idx ON users(first_access_code);
CREATE INDEX IF NOT EXISTS users_first_access_expiry_idx ON users(first_access, first_access_expires_at);

CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  school_year INTEGER NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('manha', 'tarde', 'integral')),
  teacher_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS class_students (
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (class_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('manha', 'tarde')),
  present BOOLEAN NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  UNIQUE (class_id, student_id, attendance_date, shift)
);

CREATE TABLE IF NOT EXISTS grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  unit INTEGER NOT NULL CHECK (unit BETWEEN 1 AND 4),
  subject TEXT NOT NULL,
  value NUMERIC(5,2) CHECK (value BETWEEN 0 AND 10),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  updated_by UUID NOT NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, student_id, unit, subject)
);

CREATE TABLE IF NOT EXISTS grade_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grade_id UUID NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
  old_value NUMERIC(5,2),
  new_value NUMERIC(5,2),
  old_status TEXT,
  new_status TEXT,
  edited_by UUID NOT NULL REFERENCES users(id),
  edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Preserva o historico: notas com auditoria nao podem ser excluidas em cascata.
ALTER TABLE grade_history DROP CONSTRAINT IF EXISTS grade_history_grade_id_fkey;
ALTER TABLE grade_history
  ADD CONSTRAINT grade_history_grade_id_fkey
  FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS classes_teacher_id_idx ON classes(teacher_id);
CREATE INDEX IF NOT EXISTS class_students_student_id_idx ON class_students(student_id);
CREATE INDEX IF NOT EXISTS attendance_student_date_idx ON attendance(student_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS grades_student_status_idx ON grades(student_id, status, unit);
CREATE INDEX IF NOT EXISTS grade_history_grade_id_idx ON grade_history(grade_id, edited_at DESC);

CREATE OR REPLACE FUNCTION ensure_active_teacher_assignment()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.teacher_id AND role = 'professor' AND active = TRUE) THEN
    RAISE EXCEPTION 'A turma precisa ter um professor ativo';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS classes_teacher_integrity ON classes;
CREATE TRIGGER classes_teacher_integrity
BEFORE INSERT OR UPDATE OF teacher_id ON classes
FOR EACH ROW EXECUTE FUNCTION ensure_active_teacher_assignment();

CREATE OR REPLACE FUNCTION ensure_student_enrollment()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = NEW.student_id AND u.role = 'aluno' AND u.active = TRUE
  ) THEN
    RAISE EXCEPTION 'O usuario precisa ter perfil de aluno';
  END IF;
  IF TG_TABLE_NAME IN ('attendance', 'grades') AND NOT EXISTS (
    SELECT 1 FROM class_students cs
    WHERE cs.class_id = NEW.class_id AND cs.student_id = NEW.student_id
  ) THEN
    RAISE EXCEPTION 'O aluno precisa estar vinculado a turma';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS class_students_student_integrity ON class_students;
CREATE TRIGGER class_students_student_integrity
BEFORE INSERT OR UPDATE OF student_id, class_id ON class_students
FOR EACH ROW EXECUTE FUNCTION ensure_student_enrollment();

DROP TRIGGER IF EXISTS attendance_student_integrity ON attendance;
CREATE TRIGGER attendance_student_integrity
BEFORE INSERT OR UPDATE OF student_id, class_id ON attendance
FOR EACH ROW EXECUTE FUNCTION ensure_student_enrollment();

DROP TRIGGER IF EXISTS grades_student_integrity ON grades;
CREATE TRIGGER grades_student_integrity
BEFORE INSERT OR UPDATE OF student_id, class_id ON grades
FOR EACH ROW EXECUTE FUNCTION ensure_student_enrollment();

CREATE OR REPLACE FUNCTION protect_grade_history()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'O historico de notas e somente leitura';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION record_grade_history()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.value IS DISTINCT FROM NEW.value OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO grade_history (grade_id, old_value, new_value, old_status, new_status, edited_by)
    VALUES (NEW.id, OLD.value, NEW.value, OLD.status, NEW.status, NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION allow_grade_history_insert()
RETURNS TRIGGER AS $$
BEGIN
  -- Insercao direta ocorre no nivel 1; a insercao automatica da trigger de
  -- grades ocorre no nivel 2. O valor nao pode ser forjado por uma consulta.
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'O historico de notas so pode ser criado pela alteracao de uma nota';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS grades_history_recorder ON grades;
CREATE TRIGGER grades_history_recorder
AFTER UPDATE OF value, status, updated_by ON grades
FOR EACH ROW EXECUTE FUNCTION record_grade_history();

DROP TRIGGER IF EXISTS grade_history_insert_guard ON grade_history;
CREATE TRIGGER grade_history_insert_guard
BEFORE INSERT ON grade_history
FOR EACH ROW EXECUTE FUNCTION allow_grade_history_insert();

DROP TRIGGER IF EXISTS grade_history_immutable ON grade_history;
CREATE TRIGGER grade_history_immutable
BEFORE UPDATE OR DELETE ON grade_history
FOR EACH ROW EXECUTE FUNCTION protect_grade_history();

REVOKE INSERT, UPDATE, DELETE ON grade_history FROM PUBLIC;
