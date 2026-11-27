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
  grade_id UUID NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  old_value NUMERIC(5,2),
  new_value NUMERIC(5,2),
  old_status TEXT,
  new_status TEXT,
  edited_by UUID NOT NULL REFERENCES users(id),
  edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
