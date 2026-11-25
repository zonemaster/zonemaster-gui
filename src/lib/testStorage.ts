type TestRecord = {
    id: string;
    createdAt: number;
};

export type StoredTest = TestRecord & (
    | { type: 'single'; domain: string; finished: boolean }
    | { type: 'batch'; name: string; finished?: boolean }
);

const STORE = 'tests';
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('zonemaster', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => {
                db.close();
                database = undefined;
            };
            resolve(db);
        };
        request.onerror = () => reject(request.error);
    }).catch((error) => {
        database = undefined;
        throw error;
    });

    return database;
}

async function readTestStorage<T>(read: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const request = read(db.transaction(STORE).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function writeTestStorage(write: (store: IDBObjectStore) => void): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        write(transaction.objectStore(STORE));
    });
}

export function saveTest(test: StoredTest) {
    return writeTestStorage((store) => store.put(test));
}

export async function getStoredTests(): Promise<StoredTest[]> {
    const tests = await readTestStorage<StoredTest[]>((store) => store.getAll());
    return tests.sort((first, second) => second.createdAt - first.createdAt);
}

export function getStoredTest(id: string) {
    return readTestStorage<StoredTest | undefined>((store) => store.get(id));
}

export function finishStoredTest(id: string) {
    return writeTestStorage((store) => {
        const request = store.get(id);
        request.onsuccess = () => {
            const test: StoredTest | undefined = request.result;
            if (test && !test.finished) {
                store.put({ ...test, finished: true });
            }
        };
    });
}
