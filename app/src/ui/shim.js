'use strict';
// The hub's database calls, answered from history files on this computer.
if (window.hubStore) window.claude = { use: async n => n !== 'db' ? null : { collection: p => ({ get: async () => ({ metadata: { fromCache: false }, docs: (await hubStore.list(p)).map(([id, d]) => ({ id, exists: true, data: () => d })) }) }), doc: p => ({ set: d => hubStore.set(p, d), delete: () => hubStore.del(p) }) } };
