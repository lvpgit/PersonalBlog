export interface LocalDraft {
  key: string
  id: string
  version?: number
  savedAt: number
  form: { title: string, body: string, summary: string, tags: string, project: string, seriesId: string }
}

let database: Promise<IDBDatabase> | undefined

async function edit(change: (drafts: IDBObjectStore) => void) {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('personal-blog-editor', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'key' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const db = await database
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    change(tx.objectStore('drafts'))
  })
}

export async function localDrafts() {
  const active: LocalDraft[] = []
  const cutoff = Date.now() - 7 * 86400000
  await edit(store => {
    const request = store.getAll()
    request.onsuccess = () => {
      for (const draft of request.result as LocalDraft[]) {
        if (draft.savedAt < cutoff) store.delete(draft.key)
        else active.push(draft)
      }
    }
  })
  return active.sort((a, b) => b.savedAt - a.savedAt)
}

// 每次写入使用新键。两个标签页即使从同一份副本开始，也不会互相覆盖。
export function replaceLocalDraft(previous?: string, next?: LocalDraft) {
  return edit(store => {
    if (next) store.put(next)
    if (previous) store.delete(previous)
  })
}

export function clearLocalDrafts() {
  return edit(store => store.clear())
}
