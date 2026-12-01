// 유니폼 로고 파일 임시 보관 — 문의를 제출하기 전까지 해당 브라우저(IndexedDB)에만 둔다.
// 서버로는 문의 접수(/group-order) 때 올린다.

const DB_NAME = "wu-uniform";
const STORE = "logo-files";
const KEEP_DAYS = 30;

type StoredFile = { id: string; file: File; savedAt: number };

/** 같은 파일을 다시 고르면 같은 id 가 되어 중복 저장·중복 첨부되지 않는다. */
export const uniformFileId = (file: File) => `${file.size}-${file.lastModified}-${file.name}`.replace(/,/g, "_");

function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** 저장에 성공하면 id, 브라우저가 저장을 막으면 null */
export async function saveUniformFile(file: File): Promise<string | null> {
  const id = uniformFileId(file);
  try {
    // 오래 방치된 파일은 정리한다.
    const all = await request<StoredFile[]>("readonly", (store) => store.getAll());
    const expired = all.filter((item) => Date.now() - item.savedAt > KEEP_DAYS * 86_400_000);
    for (const item of expired) await request("readwrite", (store) => store.delete(item.id));
    await request("readwrite", (store) => store.put({ id, file, savedAt: Date.now() }));
    return id;
  } catch {
    return null;
  }
}

/** 찾지 못한 id 는 결과에서 빠진다. */
export async function loadUniformFiles(ids: string[]): Promise<File[]> {
  const files: File[] = [];
  for (const id of ids) {
    try {
      const item = await request<StoredFile | undefined>("readonly", (store) => store.get(id));
      if (item) files.push(item.file);
    } catch {}
  }
  return files;
}
