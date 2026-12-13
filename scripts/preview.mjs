import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile('.env')
// Only serve the production preview on the local machine.
process.env.NITRO_HOST = '127.0.0.1'
process.env.NITRO_PORT = process.env.PORT || '3000'
await import('../.output/server/index.mjs')
