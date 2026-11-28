/* global process */
import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

pool.query(`
  SELECT current_user, session_user, current_database()
`)
.then(({ rows }) => {
  console.log('Identidade da conexão com o banco:', rows[0])
})
.catch(error => {
  console.error('Erro ao verificar conexão:', error.message)
})

const db = {
  query: (text, params) => pool.query(text, params),
  pool,
}

export default db