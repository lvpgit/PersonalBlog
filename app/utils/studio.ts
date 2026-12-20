export function studioDestination(path: unknown) {
  if (typeof path !== 'string') return '/admin'
  const section = /^\/admin\/(images|profile|stats|settings|series|projects(?:\?edit=[a-z0-9-]+)?)$/
  const editor = /^\/admin\/write\/[a-z0-9-]+(?:\?(?:(?:project|series)=[a-z0-9-]+|history=1(?:&version=\d+)?))?$/
  return section.test(path) || editor.test(path) ? path : '/admin'
}
