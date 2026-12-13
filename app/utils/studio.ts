export function studioDestination(path: unknown) {
  return typeof path === 'string'
    && /^\/admin\/(projects|profile|write\/[a-z0-9-]+(?:\?project=[a-z0-9-]+)?)$/.test(path)
    ? path : '/admin'
}
