import { useEffect, useState } from 'react'
import './App.css'

const SCHOOL_WHATSAPP = import.meta.env.VITE_SCHOOL_WHATSAPP || ''
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3333'
let csrfToken = ''

const navItems = [
  ['Início', 'inicio'],
  ['Matrícula', 'matricula-infantil'],
  ['Cadastro', 'cadastro'],
  ['Calendário', 'calendario'],
  ['Galeria', 'galeria'],
  ['Fale Conosco', 'contato'],
  ['Acesso', 'login'],
]

const shortcuts = [
  { icon: 'school', title: 'Sobre a escola', text: 'Nossa história e propósito', href: 'sobre' },
  { icon: 'blocks', title: 'Educação Infantil', text: 'Descobrir, brincar e crescer', href: 'matricula-infantil' },
  { icon: 'book', title: 'Ensino Fundamental', text: 'Aprender com significado', href: 'matricula-fundamental' },
  { icon: 'calendar', title: 'Calendário escolar', text: 'Datas e momentos importantes', href: 'calendario' },
  { icon: 'image', title: 'Galeria de fotos', text: 'Um pouco da nossa rotina', href: 'galeria' },
  { icon: 'message', title: 'Fale conosco', text: 'Estamos aqui para ouvir', href: 'contato' },
]

const events = [
  { date: '20 NOV', title: 'Feriado nacional', description: 'Não haverá aula nesta data.' },
  { date: 'A DEFINIR', title: 'Próximas datas', description: 'Novos eventos serão publicados em breve.' },
]

function Icon({ name, size = 22 }) {
  const paths = {
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    menu: <><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" /></>,
    school: <><path d="m3 10 9-5 9 5-9 5-9-5Z" /><path d="M6 12v5c3 2 9 2 12 0v-5M21 10v6" /></>,
    blocks: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" /><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m4 17 5-5 3 3 2-2 6 5" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3-.5L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function PageIntro({ eyebrow, title, description }) {
  return <section className="page-intro"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></section>
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken
  const response = await fetch(`${API_URL}/api/auth/csrf`, { credentials: 'include' })
  const data = await response.json()
  if (!response.ok || !data.token) throw new Error('Não foi possível iniciar uma sessão segura.')
  csrfToken = data.token
  return csrfToken
}

function Home() {
  return <>
    <section className="hero-section" id="inicio"><div className="hero-image" role="img" aria-label="Imagem de referência de uma escola" /><div className="hero-overlay" /><div className="hero-content"><p className="eyebrow light"><span /> Bem-vindo ao Baripe</p><h1>Educar é transformar<br /><em>o futuro.</em></h1><p className="hero-description">Um novo dia de descobertas começa aqui, com amor, respeito e muito aprendizado!</p><a className="button button-light" href="#sobre">Conheça nossa escola <Icon name="arrow" size={18} /></a></div><span className="hero-note">Educação que acolhe<br />e prepara para a vida</span></section>
    <section className="notice" id="comunicados"><div className="notice-icon"><Icon name="message" size={21} /></div><div><p className="label">Comunicado importante</p><p>Dia 20 de novembro não haverá aula em virtude do feriado.</p></div><a href="#calendario" className="text-link">Ver comunicados <Icon name="arrow" size={16} /></a></section>
    <section className="section quick-section"><div className="section-heading"><div><p className="eyebrow">Em um só lugar</p><h2>Acesso rápido</h2></div><p>Encontre com facilidade tudo o que precisa saber sobre a nossa escola.</p></div><div className="shortcut-grid">{shortcuts.map((item) => <a className="shortcut-card" href={'#' + item.href} key={item.title}><span className="card-icon"><Icon name={item.icon} size={21} /></span><span><strong>{item.title}</strong><small>{item.text}</small></span><Icon name="arrow" size={17} /></a>)}</div></section>
    <section className="section about-section" id="sobre"><div className="about-image" role="img" aria-label="Ambiente escolar acolhedor" /><div className="about-copy"><p className="eyebrow">Nossa essência</p><h2>Um lugar para aprender, crescer e pertencer.</h2><p>O Núcleo de Educação Baripe acredita que cada criança carrega um mundo de possibilidades. Por isso, construímos uma experiência de aprendizagem com presença, cuidado e propósito.</p><p>Nosso compromisso é caminhar ao lado das famílias, respeitando cada etapa e celebrando cada descoberta.</p><a className="button button-dark" href="#contato">Fale conosco <Icon name="arrow" size={18} /></a></div></section>
    <section className="section events-section"><div className="section-heading"><div><p className="eyebrow">Acompanhe de perto</p><h2>Próximos momentos</h2></div><a className="text-link" href="#calendario">Ver calendário completo <Icon name="arrow" size={16} /></a></div><div className="events-list">{events.map((event) => <article className="event" key={event.date}><time>{event.date}</time><div><h3>{event.title}</h3><p>{event.description}</p></div><Icon name="arrow" size={18} /></article>)}</div></section>
    <section className="quote-section"><div className="quote-mark">“</div><blockquote>Educação não transforma o mundo.<br /><strong>Educação muda pessoas.</strong><br />Pessoas transformam o mundo.</blockquote><cite>— Paulo Freire</cite></section>
  </>
}

function EnrollmentForm({ level }) {
  const [form, setForm] = useState({ responsible: '', student: '', phone: '', message: '' })
  const [status, setStatus] = useState('')
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  const submit = (event) => {
    event.preventDefault()
    if (!SCHOOL_WHATSAPP) {
      setStatus('Configure o número oficial em VITE_SCHOOL_WHATSAPP para ativar o WhatsApp.')
      return
    }
    const text = ['Olá! Gostaria de solicitar informações sobre matrícula.', '', `Modalidade: ${level}`, `Responsável: ${form.responsible}`, `Aluno(a): ${form.student}`, `Telefone: ${form.phone}`, form.message ? `Mensagem: ${form.message}` : ''].filter(Boolean).join('\n')
    window.open(`https://wa.me/${SCHOOL_WHATSAPP.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }
  return <form className="enrollment-form" onSubmit={submit}><div className="form-grid"><label>Nome do responsável<input required name="responsible" value={form.responsible} onChange={update} placeholder="Como podemos chamar você?" /></label><label>Nome do aluno(a)<input required name="student" value={form.student} onChange={update} placeholder="Nome completo" /></label><label>Telefone<input required name="phone" value={form.phone} onChange={update} placeholder="(00) 00000-0000" /></label><label>Modalidade<select value={level} disabled><option>{level}</option></select></label></div><label>Mensagem <span className="optional">(opcional)</span><textarea name="message" value={form.message} onChange={update} rows="4" placeholder="Conte um pouco sobre o que você precisa saber..." /></label><button className="button button-dark" type="submit">Enviar pelo WhatsApp <Icon name="arrow" size={18} /></button>{status && <p className="form-status" role="alert">{status}</p>}</form>
}

function Enrollment({ level }) {
  return <><PageIntro eyebrow="Faça parte" title={`Matrícula — ${level}`} description="Preencha seus dados e fale com a equipe da escola pelo WhatsApp para receber as orientações de matrícula." /><section className="section form-section"><div className="form-heading"><div><p className="eyebrow">Primeiro contato</p><h2>Vamos conversar?</h2></div><p>Responderemos com as informações necessárias para o próximo passo.</p></div><EnrollmentForm level={level} /></section></>
}

function Cadastro() {
  return <><PageIntro eyebrow="Comunidade Baripe" title="Cadastro" description="Cadastre seus dados para receber comunicados e novidades do Núcleo de Educação Baripe." /><section className="section form-section"><div className="form-heading"><div><p className="eyebrow">Mantenha-se informado</p><h2>Cadastro de interesse</h2></div><p>Este cadastro é uma demonstração da estrutura. Os dados serão conectados ao sistema oficial posteriormente.</p></div><EnrollmentForm level="Cadastro de interesse" /></section></>
}

function Calendario() {
  return <><PageIntro eyebrow="Organize-se" title="Calendário escolar" description="Acompanhe as principais datas e comunicados da comunidade escolar." /><section className="section calendar-page"><div className="calendar-note"><span className="card-icon"><Icon name="calendar" size={22} /></span><div><p className="eyebrow">Agenda</p><h2>Datas importantes</h2><p>As datas oficiais serão atualizadas pela escola conforme o calendário letivo.</p></div></div><div className="events-list">{events.map((event) => <article className="event" key={event.date}><time>{event.date}</time><div><h3>{event.title}</h3><p>{event.description}</p></div><Icon name="arrow" size={18} /></article>)}</div></section></>
}

function Galeria() {
  return <><PageIntro eyebrow="Nossa rotina" title="Galeria" description="Momentos de aprendizagem, convivência e descobertas no Núcleo de Educação Baripe." /><section className="section gallery-page"><div className="gallery-grid"><div className="gallery-photo gallery-photo-one" /><div className="gallery-photo gallery-photo-two" /><div className="gallery-photo gallery-photo-three" /><div className="gallery-empty"><Icon name="image" size={25} /><p>A galeria oficial será atualizada com fotos da escola.</p></div></div></section></>
}

function Contato() {
  return <><PageIntro eyebrow="Estamos à disposição" title="Fale Conosco" description="Entre em contato com o Núcleo de Educação Baripe. Será um prazer conversar com você." /><section className="section contact-page"><div className="contact-copy"><p className="eyebrow">Canais de atendimento</p><h2>Vamos manter essa conversa aberta.</h2><p>Os canais oficiais da escola serão adicionados aqui assim que os dados de contato forem cadastrados.</p><div className="contact-list"><span><Icon name="message" size={20} /> WhatsApp</span><span><Icon name="pin" size={20} /> Localização</span><span><Icon name="school" size={20} /> Secretaria escolar</span></div></div><div className="contact-card"><Icon name="check" size={27} /><h3>Precisa de informações sobre matrícula?</h3><p>Use o formulário e fale diretamente com a equipe da escola.</p><a className="button button-dark" href="#matricula-infantil">Solicitar informações <Icon name="arrow" size={18} /></a></div></section></>
}

function AuthPage() {
  const [firstAccess, setFirstAccess] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', accessCode: '' })
  const [status, setStatus] = useState('')
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  const submit = async (event) => {
    event.preventDefault(); setStatus('')
    try {
      const response = await fetch(`${API_URL}/api/auth/${firstAccess ? 'first-access' : 'login'}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrfToken() }, body: JSON.stringify(firstAccess ? { accessCode: form.accessCode, password: form.password } : { email: form.email, password: form.password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível continuar.')
      window.location.hash = data.user.role === 'secretaria' || data.user.role === 'admin' ? 'secretaria' : data.user.role === 'professor' ? 'professor' : data.user.role === 'aluno' ? 'aluno' : 'inicio'
    } catch (error) { setStatus(error.message) }
  }
  return <><PageIntro eyebrow="Área restrita" title={firstAccess ? 'Primeiro acesso' : 'Entrar'} description={firstAccess ? 'Use o código fornecido pela secretaria para criar sua senha.' : 'Acesse sua área com o e-mail e a senha cadastrados pela secretaria.'} /><section className="section auth-section"><form className="enrollment-form" onSubmit={submit}>{firstAccess ? <label>Código de primeiro acesso<input required name="accessCode" value={form.accessCode} onChange={update} placeholder="Ex.: A1B2C3D4" /></label> : <label>E-mail<input required type="email" name="email" value={form.email} onChange={update} placeholder="seu@email.com" /></label>}<label>Senha<input required minLength="8" type="password" name="password" value={form.password} onChange={update} placeholder="Mínimo de 8 caracteres" /></label><button className="button button-dark" type="submit">{firstAccess ? 'Criar senha' : 'Entrar'} <Icon name="arrow" size={18} /></button>{status && <p className="form-status" role="alert">{status}</p>}<button className="text-button" type="button" onClick={() => { setFirstAccess(!firstAccess); setStatus('') }}>{firstAccess ? 'Já criei minha senha — entrar' : 'Primeiro acesso — criar minha senha'}</button></form></section></>
}

function Secretaria() {
  const [form, setForm] = useState({ name: '', email: '', role: 'aluno' }); const [users, setUsers] = useState([]); const [status, setStatus] = useState('')
  const load = async () => { const data = await apiFetch('/api/secretaria/users'); setUsers(data.users) }
  useEffect(() => { let active = true; apiFetch('/api/secretaria/users').then((data) => { if (active) setUsers(data.users) }).catch((error) => { if (active) setStatus(error.message) }); return () => { active = false } }, [])
  const submit = async (event) => { event.preventDefault(); setStatus(''); try { const data = await apiFetch('/api/secretaria/users', { method: 'POST', body: JSON.stringify(form) }); setStatus(`Cadastro criado. Código de primeiro acesso: ${data.user.first_access_code}`); setForm({ name: '', email: '', role: 'aluno' }); load() } catch (error) { setStatus(error.message) } }
  return <><PageIntro eyebrow="Área da secretaria" title="Cadastros" description="Cadastre alunos e professores e entregue o código para o primeiro acesso." /><section className="section secretary-page"><form className="enrollment-form" onSubmit={submit}><div className="form-grid"><label>Nome completo<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>E-mail<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Perfil<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="aluno">Aluno</option><option value="professor">Professor</option></select></label></div><button className="button button-dark" type="submit">Cadastrar usuário <Icon name="arrow" size={18} /></button>{status && <p className="form-status" role="status">{status}</p>}</form><div className="user-list"><div className="section-heading"><div><p className="eyebrow">Registros</p><h2>Usuários cadastrados</h2></div></div>{users.map((user) => <div className="user-row" key={user.id}><span><strong>{user.name}</strong><small>{user.email}</small></span><span>{user.role}</span><span>{user.first_access ? 'Primeiro acesso pendente' : 'Ativo'}</span></div>)}</div><ClassManagement users={users} /></section></>
}

function ClassManagement({ users }) {
  const [classes, setClasses] = useState([]); const [classForm, setClassForm] = useState({ name: '', schoolYear: new Date().getFullYear(), shift: 'manha', teacherId: '' }); const [studentId, setStudentId] = useState(''); const [selectedClass, setSelectedClass] = useState(''); const [status, setStatus] = useState('')
  const teachers = users.filter((user) => user.role === 'professor'); const students = users.filter((user) => user.role === 'aluno')
  const load = async () => { const data = await apiFetch('/api/secretaria/classes'); setClasses(data.classes) }
  useEffect(() => { let active = true; apiFetch('/api/secretaria/classes').then((data) => { if (active) setClasses(data.classes) }).catch((error) => { if (active) setStatus(error.message) }); return () => { active = false } }, [])
  const createClass = async (event) => { event.preventDefault(); try { await apiFetch('/api/secretaria/classes', { method: 'POST', body: JSON.stringify(classForm) }); setStatus('Turma criada com sucesso.'); setClassForm({ ...classForm, name: '' }); load() } catch (error) { setStatus(error.message) } }
  const enrollStudent = async (event) => { event.preventDefault(); try { await apiFetch(`/api/secretaria/classes/${selectedClass}/students`, { method: 'POST', body: JSON.stringify({ studentId }) }); setStatus('Aluno vinculado à turma.'); setStudentId('') } catch (error) { setStatus(error.message) } }
  return <div className="class-management"><div className="section-heading"><div><p className="eyebrow">Organização acadêmica</p><h2>Turmas e vínculos</h2></div><p>Crie turmas, defina o professor responsável e vincule alunos.</p></div><form className="enrollment-form" onSubmit={createClass}><div className="form-grid"><label>Nome da turma<input required value={classForm.name} onChange={(event) => setClassForm({ ...classForm, name: event.target.value })} placeholder="Ex.: 3º ano A" /></label><label>Ano letivo<input required type="number" value={classForm.schoolYear} onChange={(event) => setClassForm({ ...classForm, schoolYear: Number(event.target.value) })} /></label><label>Turno<select value={classForm.shift} onChange={(event) => setClassForm({ ...classForm, shift: event.target.value })}><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="integral">Integral</option></select></label><label>Professor responsável<select required value={classForm.teacherId} onChange={(event) => setClassForm({ ...classForm, teacherId: event.target.value })}><option value="">Selecione</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label></div><button className="button button-dark" type="submit">Criar turma <Icon name="arrow" size={18} /></button></form><form className="enrollment-form enrollment-link-form" onSubmit={enrollStudent}><label>Turma<select required value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}><option value="">Selecione</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.teacher_name || 'Sem professor'}</option>)}</select></label><label>Aluno<select required value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Selecione</option>{students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label><button className="button button-outline" type="submit">Vincular aluno</button></form>{status && <p className="portal-status">{status}</p>}<div className="class-list">{classes.map((item) => <div className="user-row" key={item.id}><span><strong>{item.name}</strong><small>{item.school_year} · {item.shift}</small></span><span>{item.teacher_name || 'Sem professor'}</span><span>{item.student_count} aluno(s)</span></div>)}</div></div>
}

async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = await getCsrfToken()
  const response = await fetch(`${API_URL}${path}`, { ...options, credentials: 'include', headers })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os dados.')
  return data
}

function ProfessorPortal() {
  const [classes, setClasses] = useState([]); const [selected, setSelected] = useState(''); const [students, setStudents] = useState([]); const [tab, setTab] = useState('attendance'); const [shift, setShift] = useState('manha'); const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [attendance, setAttendance] = useState({}); const [grade, setGrade] = useState({ studentId: '', unit: 1, subject: '', value: '', status: 'draft' }); const [status, setStatus] = useState('')
  useEffect(() => { apiFetch('/api/teacher/classes').then((data) => { setClasses(data.classes); if (data.classes[0]) setSelected(data.classes[0].id) }).catch((error) => setStatus(error.message)) }, [])
  useEffect(() => { if (selected) apiFetch(`/api/teacher/classes/${selected}/students`).then((data) => { setStudents(data.students); setGrade((old) => ({ ...old, studentId: data.students[0]?.id || '' })) }).catch((error) => setStatus(error.message)) }, [selected])
  const saveAttendance = async (event) => { event.preventDefault(); try { const records = students.map((student) => ({ studentId: student.id, present: attendance[student.id] !== false })); await apiFetch(`/api/teacher/classes/${selected}/attendance`, { method: 'POST', body: JSON.stringify({ attendanceDate: date, shift, records }) }); setStatus('Chamada salva com sucesso.') } catch (error) { setStatus(error.message) } }
  const saveGrade = async (event, nextStatus = event?.nativeEvent?.submitter?.textContent?.includes('Publicar') ? 'published' : 'draft') => { event?.preventDefault(); const payload = { ...grade, status: nextStatus, value: grade.value === '' ? null : Number(grade.value) }; try { await apiFetch(`/api/teacher/classes/${selected}/grades`, { method: 'POST', body: JSON.stringify(payload) }); setStatus(nextStatus === 'published' ? 'Nota publicada para o aluno.' : 'Nota salva como rascunho.') } catch (error) { setStatus(error.message) } }
  return <><PageIntro eyebrow="Área do professor" title="Portal do professor" description="Gerencie suas turmas, registre a chamada e lance notas com segurança." /><section className="section portal-section"><div className="portal-toolbar"><label>Turma<select value={selected} onChange={(event) => setSelected(event.target.value)}>{classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.shift}</option>)}</select></label><div className="portal-tabs"><button className={tab === 'attendance' ? 'selected' : ''} onClick={() => setTab('attendance')}>Chamada</button><button className={tab === 'grades' ? 'selected' : ''} onClick={() => setTab('grades')}>Notas</button></div></div>{tab === 'attendance' ? <form className="portal-card" onSubmit={saveAttendance}><div className="form-grid"><label>Data<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Turno<select value={shift} onChange={(event) => setShift(event.target.value)}><option value="manha">Manhã</option><option value="tarde">Tarde</option></select></label></div><div className="student-table">{students.map((student) => <label key={student.id}><span>{student.name}</span><select value={attendance[student.id] === false ? 'false' : 'true'} onChange={(event) => setAttendance({ ...attendance, [student.id]: event.target.value === 'true' })}><option value="true">Presente</option><option value="false">Falta</option></select></label>)}</div><button className="button button-dark" type="submit">Salvar chamada <Icon name="arrow" size={18} /></button></form> : <form className="portal-card" onSubmit={saveGrade}><div className="form-grid"><label>Aluno<select value={grade.studentId} onChange={(event) => setGrade({ ...grade, studentId: event.target.value })}>{students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label><label>Unidade<select value={grade.unit} onChange={(event) => setGrade({ ...grade, unit: Number(event.target.value) })}><option value="1">1ª unidade</option><option value="2">2ª unidade</option><option value="3">3ª unidade</option><option value="4">4ª unidade</option></select></label><label>Disciplina<input required value={grade.subject} onChange={(event) => setGrade({ ...grade, subject: event.target.value })} placeholder="Ex.: Matemática" /></label><label>Nota<input type="number" min="0" max="10" step="0.1" value={grade.value} onChange={(event) => setGrade({ ...grade, value: event.target.value })} placeholder="0 a 10" /></label></div><div className="grade-actions"><button className="button button-outline" type="submit" onClick={() => setGrade({ ...grade, status: 'draft' })}>Salvar rascunho</button><button className="button button-dark" type="submit" onClick={() => setGrade({ ...grade, status: 'published' })}>Publicar nota <Icon name="arrow" size={18} /></button></div></form>}{status && <p className="portal-status">{status}</p>}</section></>
}

function StudentPortal() {
  const [data, setData] = useState({ attendance: [], grades: [], documents: [] }); const [status, setStatus] = useState('')
  useEffect(() => { apiFetch('/api/student/dashboard').then(setData).catch((error) => setStatus(error.message)) }, [])
  const present = data.attendance.filter((item) => item.present).length; const absences = data.attendance.length - present
  return <><PageIntro eyebrow="Área do aluno" title="Portal do aluno" description="Acompanhe suas faltas, notas publicadas, boletim e documentos em um só lugar." /><section className="section student-dashboard">{status && <p className="portal-status">{status}</p>}<div className="student-summary"><div><small>Presenças</small><strong className="number-green">{present}</strong></div><div><small>Faltas</small><strong className="number-red">{absences}</strong></div><div><small>Notas publicadas</small><strong>{data.grades.length}</strong></div></div><div className="dashboard-grid"><div className="portal-card"><p className="eyebrow">Desempenho</p><h2>Notas por unidade</h2>{data.grades.length ? data.grades.map((grade, index) => <div className="grade-row" key={`${grade.subject}-${grade.unit}-${index}`}><span><strong>{grade.subject}</strong><small>{grade.unit}ª unidade</small></span><b className={Number(grade.value) >= 6 ? 'grade-good' : 'grade-low'}>{grade.value ?? '—'}</b></div>) : <p className="empty-state">Nenhuma nota publicada ainda.</p>}</div><div className="portal-card"><p className="eyebrow">Frequência</p><h2>Últimos registros</h2>{data.attendance.slice(0, 6).map((item, index) => <div className="attendance-row" key={`${item.attendance_date}-${index}`}><span>{new Date(item.attendance_date).toLocaleDateString('pt-BR')}</span><b className={item.present ? 'grade-good' : 'grade-low'}>{item.present ? 'Presente' : 'Falta'}</b></div>)}{!data.attendance.length && <p className="empty-state">Nenhum registro de chamada ainda.</p>}</div></div><div className="portal-card documents-card"><p className="eyebrow">Secretaria</p><h2>Documentos</h2>{data.documents.length ? data.documents.map((document) => <a href={document.file_url} target="_blank" rel="noreferrer" key={document.id}>{document.title} <Icon name="arrow" size={16} /></a>) : <p className="empty-state">Nenhum documento disponível.</p>}</div></section></>
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [page, setPage] = useState(window.location.hash.slice(1) || 'inicio')
  useEffect(() => {
    const onHashChange = () => { setPage(window.location.hash.slice(1) || 'inicio'); setMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  const currentPage = page === 'matricula-fundamental' ? <Enrollment level="Ensino Fundamental" /> : page === 'matricula-infantil' ? <Enrollment level="Educação Infantil" /> : page === 'cadastro' ? <Cadastro /> : page === 'calendario' ? <Calendario /> : page === 'galeria' ? <Galeria /> : page === 'contato' ? <Contato /> : page === 'login' ? <AuthPage /> : page === 'secretaria' ? <Secretaria /> : page === 'professor' ? <ProfessorPortal /> : page === 'aluno' ? <StudentPortal /> : <Home />
  return <div className="site-shell"><header className="site-header"><a className="brand" href="#inicio" onClick={() => setMenuOpen(false)} aria-label="Núcleo de Educação Baripe - início"><span className="brand-mark">N</span><span><strong>Núcleo de Educação</strong><small>BARIPE</small></span></a><nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Navegação principal">{navItems.map(([label, href]) => <a key={href} className={page === href ? 'active' : ''} href={'#' + href} onClick={() => setMenuOpen(false)}>{label}</a>)}</nav><button className="menu-button" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Abrir menu"><Icon name="menu" size={24} /></button></header><main>{currentPage}</main><footer className="site-footer" id="contato"><div className="footer-main"><div className="footer-brand"><a className="brand brand-footer" href="#inicio"><span className="brand-mark">N</span><span><strong>Núcleo de Educação</strong><small>BARIPE</small></span></a><p>Educação que acolhe,<br />transforma e inspira.</p></div><div className="footer-column"><p className="footer-label">Navegue</p><a href="#sobre">Sobre a escola</a><a href="#matricula-infantil">Matrículas</a><a href="#calendario">Calendário</a></div><div className="footer-column"><p className="footer-label">Fale conosco</p><span>Instagram</span><span>WhatsApp</span><span>Telefone</span><span><Icon name="pin" size={15} /> Localização</span></div></div><div className="footer-bottom"><span>© 2026 Núcleo de Educação Baripe. Todos os direitos reservados.</span><span>Informações de contato em atualização.</span></div></footer></div>
}

export default App

