export function studioDestination(path: unknown) {
  if (typeof path !== 'string') return '/admin'
  if (/^\/admin\?(?:trash|project|series)=[a-z0-9-]{1,64}$/.test(path)) return path
  if (/^\/admin\/links(?:\?target=(articles|projects|series)\/[a-z0-9-]{1,64})?$/.test(path)) return path
  if (/^\/admin\/write\/[a-z0-9-]{1,64}\?ref=(articles|projects|series)\/[a-z0-9-]{1,64}&at=[1-9]\d*(?:&back=1)?$/.test(path)) return path
  const section = /^\/admin\/(images(?:\?view=check)?|profile|stats|settings|series|projects(?:\?edit=[a-z0-9-]+)?)$/
  const editor = /^\/admin\/write\/[a-z0-9-]+(?:\?(?:(?:project|series)=[a-z0-9-]+|picture=[1-9]\d*&rev=\d+|history=1(?:&version=\d+)?))?$/
  return section.test(path) || editor.test(path) ? path : '/admin'
}
