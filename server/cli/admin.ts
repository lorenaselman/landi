// pnpm admin:create <email> "<Nombre>"  — Landi team account; asks for the password (hidden), or reads ADMIN_PASSWORD
// (Artists get their accounts through invitation links from the panel.)
// pnpm admin:list
// pnpm admin:remove <email>
import { createInterface } from 'node:readline'
import { createAdmin } from '../auth'
import { openDb } from '../db'

const [cmd, email, name] = process.argv.slice(2)
const db = await openDb()

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream }
    let prompted = false
    out._writeToOutput = (s: string) => {
      if (!prompted) {
        out.output.write(s)
        prompted = true
      }
    }
    rl.question(question, (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolve(answer)
    })
  })
}

try {
  if (cmd === 'create') {
    if (!email || !name) throw new Error('Uso: pnpm admin:create <email> "<Nombre>"')
    let password = process.env.ADMIN_PASSWORD ?? ''
    if (!password) {
      password = await askHidden('Contraseña (mín. 10 caracteres): ')
      if ((await askHidden('Repetila: ')) !== password) throw new Error('Las contraseñas no coinciden.')
    }
    const admin = await createAdmin(db, email, name, password)
    console.log(`Cuenta creada: ${admin.name} <${admin.email}>. Entrá en /admin.`)
  } else if (cmd === 'list') {
    const { rows } = await db.query<{ email: string; name: string; role: string; artist: string | null; last_login_at: Date | null }>(
      'select u.email, u.name, u.role, a.name artist, u.last_login_at from admin_users u left join artists a on a.slug = u.artist_slug order by u.role, u.email',
    )
    if (!rows.length) console.log('No hay cuentas. Creá una con: pnpm admin:create <email> "<Nombre>"')
    for (const r of rows) console.log(`${r.role === 'artist' ? `Artista (${r.artist})` : 'Equipo'} · ${r.name} <${r.email}> · último ingreso: ${r.last_login_at ? r.last_login_at.toISOString().slice(0, 16).replace('T', ' ') : 'nunca'}`)
  } else if (cmd === 'remove') {
    if (!email) throw new Error('Uso: pnpm admin:remove <email>')
    const { affectedRows } = await db.query('delete from admin_users where email = $1', [email.trim().toLowerCase()])
    console.log(affectedRows ? `Cuenta eliminada: ${email}` : `No hay ninguna cuenta con ${email}.`)
  } else {
    throw new Error('Comandos: create, list, remove')
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exitCode = 1
} finally {
  await db.close()
}
