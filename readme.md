# Polystore [![npm install polystore](https://img.shields.io/badge/npm%20install-polystore-blue.svg)](https://www.npmjs.com/package/polystore) [![tests](https://github.com/franciscop/polystore/workflows/tests/badge.svg)](https://github.com/franciscop/polystore/actions) [![gzip size](https://img.badgesize.io/franciscop/polystore/master/index.js.svg?label=gzip&logo=&compression=gzip)](https://github.com/franciscop/polystore/blob/master/index.js) [![deps](https://img.shields.io/badge/deps-0-limegreen.svg)](https://github.com/franciscop/polystore/blob/master/package.json)

A key-value library to unify the API of [many adapters](#adapters): localStorage, Redis, FileSystem, SQLite, etc.

```js
import kv from "polystore";
const store1 = kv(new Map()); // in-memory
const store2 = kv(localStorage); // Persist in the browser
const store3 = kv(redisClient); // Use a Redis client for backend persistence
const store4 = kv(yourOwnStore); // Create a store based on your code
// Many more adapters available
```

These are all the methods of the [API](#api) (they are all `async`):

- [`.get(key)`](#get): read a single value, or `null` if it doesn't exist or is expired.
- [`.set(key, value, options?)`](#set): save a single value that is serializable.
- [`.add(value, options?)`](#add): save a single value with an auto-generated key.
- [`.has(key)`](#has): check whether a key exists and is not expired.
- [`.del(key)`](#del): delete a single key/value from the store.
- [`.prefix(prefix)`](#prefix): create a sub-store that manages the keys with that prefix.
- [`.expires(expires)`](#expires): create a sub-store with a different default expiration.
- [Iterator](#iterator): go through all of the key/values one by one.
- [`.keys()`](#keys): get a list of all the available keys in the store.
- [`.values()`](#values): get a list of all the available values in the store.
- [`.entries()`](#entries): get a list of all the available key-value pairs.
- [`.all()`](#all): get an object of all the key:values mapped.
- [`.clear()`](#clear): delete **all** of the data in the store, effectively resetting it.
- [`.prune()`](#prune): delete only the **expired** data from the store.
- [`.close()`](#close): (only _some_ stores) ends the connection to the store.

Available adapters for the KV store:

- [**Memory** `new Map()`](#memory) (fe+be): an in-memory API to keep your KV store.
- [**Local Storage** `localStorage`](#local-storage) (fe): persist the data in the browser's localStorage.
- [**Session Storage** `sessionStorage`](#session-storage) (fe): persist the data in the browser's sessionStorage.
- [**Cookies** `"cookie"`](#cookies) (fe): persist the data using cookies.
- [**LocalForage** `localForage`](#local-forage) (fe): persist the data on IndexedDB.
- [**Redis** `redisClient`](#redis) (be): use the Redis instance that you connect to.
- [**SQLite** `sqlite`](#sqlite) (be): use a SQLite instance with a table called `kv`.
- [**Fetch API** `"https://..."`](#fetch-api) (fe+be): call an API to save/retrieve the data.
- [**File** `"file:///[...].json"`](#file) (be): store the data in a single JSON file in your FS.
- [**Folder** `"file:///[...]/"`](#folder) (be): store each key in a folder as json files.
- [**Cloudflare KV** `env.KV_NAMESPACE`](#cloudflare-kv) (be): use Cloudflare's KV store.
- [**Postgres** `pg`](#postgres) (be): use PostgreSQL with the pg library.
- [**Level** `new Level('example', { valueEncoding: 'json' })`](#level) (fe+be): support the whole Level ecosystem.
- [**Etcd** `new Etcd3()`](#etcd) (be): the Microsoft's high performance KV store.
- [**_Custom_** `{}`](#creating-a-store) (fe+be): create your own store with just 2 methods!

I made this library to be used as a "building block" of other libraries, so that _your library_ can accept many cache stores effortlessly! It's universal (Node.js, Bun and the Browser), idempotent (`kv(kv(A))` ~= `kv(A)`) and tiny (~5KB gzipped). For example, let's say you create an API library, then you can accept the stores from your client:

```js
import MyApi from "my-api";

MyApi({ cache: new Map() }); // OR
MyApi({ cache: localStorage }); // OR
MyApi({ cache: redisClient }); // OR
MyApi({ cache: env.KV_NAMESPACE }); // OR
// ...
```

## Getting started

First, install `polystore` and whatever [supported adapter](#adapters) that you prefer. Let's see Redis as an example here:

```sh
npm i polystore redis
```

Then import both, initialize the Redis client and pass it to Polystore:

```js
import kv from "polystore";
import { createClient } from "redis";

// Import the Redis configuration
const REDIS = process.env.REDIS_URL;

// Wrap the redis client with Polystore (kv()); it connects automatically
const store = kv(createClient({ url: REDIS }));
```

This follows the recommended naming, the default exported `kv()` for the base function, then `store` for the store instance. Now your store is ready to use! Add, set, get, del different keys. [See full API](#api).

```js
const key = await store.add("Hello");

console.log(await store.get(key));
// Hello

await store.del(key);
```

## API

The base `kv()` initialization is shared across adapters ([see full adapters list](#adapters)); an argument that receives the adapter or a string representing the adapter and then the options:

```js
import kv from "polystore";

// Initialize it; NO "new"; NO "await", just a plain function wrap:
const store = kv(MyClientInstance, { expires: null, prefix: "" });

// use the store
```

Pass the client itself; those with a connection (Redis, Postgres) are connected for you.

> [!NOTE]
> `store.type` tells you which adapter is in use, and it is available right away since the client is inspected when you call `kv()`:
>
> ```js
> kv(createClient()).type; // "REDIS"
> kv(new Map()).type; // "MEMORY"
> ```
>
> A promise of a client also works, for example `kv(createClient().connect())`, but it logs a warning and `store.type` reads `"PROMISE"` until the client arrives.

You can enforce **types** for the values either at store creation or at the method level:

```ts
// At the store level
const store = kv<number>(new Map());
store.get("abc"); // number | null
store.set("abc", 10);

store.set("abc", "hello"); // FAILS
```

```ts
// At the method level
const store = kv(new Map());
store.get<number>("abc"); // number | null
store.set<number>("abc", 10);

store.set<number>("abc", "hello"); // FAILS
```

> [!WARNING]
> If you enforce types at _both_ the store level and method level, the method type must be a subset of the store type. For example, `kv<string | number>().get<string>("a")` works, but `kv<string>().get<number>("a")` will show an error as expected.

Store values must be JSON-like data. The Serializable type represents values composed of `string`, `number`, `boolean`, `null`, and `arrays` and plain `objects` whose values are serializable. Class instances or non-plain objects will lose their prototypes and methods when stored.

These are the exported **types**, `Adapter`, `Serializable`, `Store`, `StoreType` and `Options`:

```ts
import kv from "polystore";
import type { Adapter, Serializable, Store, StoreType, Options } from "polystore";

const adapter: Adapter = ...;  // See #creating-a-store
const store: Store = kv(adapter, opts as Options);
const key = await store.set('hello', 'b', opts as Options)
const value: Serializable = await store.get('hello');
const type: StoreType = store.type;  // "MEMORY", "REDIS", "FILE", ...
```

If you need to normalize a value that may or may not already be a store, pass it back through `kv()`, which is idempotent.

### .get()

Retrieves a single value from the store. If the key has never been set, was deleted, or has expired, it returns `null`:

```ts
const value = await store.get(key: string);

console.log(await store.get("key1"));  // "Hello World"
console.log(await store.get("key2"));  // ["my", "grocery", "list"]
console.log(await store.get("key3"));  // { name: "Francisco" }
```

You can specify the type of the return:

```ts
console.log(await store.get<string>("key1"));  // "Hello World"
console.log(await store.get<string[]>("key2"));  // ["my", "grocery", "list"]
console.log(await store.get<User>("key3"));  // { name: "Francisco" }
```

<details>
  <summary>The value and its types must be **Serializable**</summary>

The value returned by `.get()` must be **serializable**. Valid types include:

* `string`, `number`, `boolean`
* Arrays or plain objects whose values are themselves serializable
* Nested `null` values are allowed

Class instances or non-plain objects will lose their prototypes and methods when stored. Only JSON-serializable data is safe. Examples:

```ts
// Valid
type ValueType = string;
type ValueType = string | number;
type ValueType = { id: number; name: string; age: number | null };

// Invalid
type ValueType = Date;      // Loses prototype
type ValueType = null;      // Only allowed as nested value
type ValueType = Infinity;  // Not serializable
```

In short, only JSON-serializable data is safe to store.

</details>

When there's no value (either never set, deleted, or expired), `.get()` will return `null`:

```ts
// Never set
console.log(await store.get("key1"));   // null

// Deleted
await store.set("key2", "Hello");
console.log(await store.get("key2"));   // "Hello"
await store.del('key2');
console.log(await store.get("key2"));   // null

// Expired
await store.set("key3", "Hello", { expires: "1s" });
console.log(await store.get("key3"));   // "Hello"
await new Promise((done) => setTimeout(done, 2000)); // Wait 2 seconds
console.log(await store.get("key3"));   // null (already expired)
```

If you are using a substore with `.prefix()`, `.get()` will respect it:

```ts
const session = store.prefix('session:');

console.log(await session.get('key1')); 
// Same as store.get("session:key1")
```


### .set()

Create or update a value in the store. Will return a promise that resolves with the key when the value has been saved:

```ts
const key = await store.set(
  key: string,
  value: any,
  options?: { expires?: number|string; prefix?: string }
);

await store.set("key1", "Hello World");
await store.set("key2", ["my", "grocery", "list"], { expires: "1h" });
await store.set("key3", { name: "Francisco" }, { expires: 60 * 60 });
```

You can specify the type either at [the store level](#api) or at the method level:

```ts
await store.set<string>("key1", "Hello World");
await store.set<string[]>("key2", ["my", "grocery", "list"]);
await store.set<User>("key3", { name: "Francisco" });
```

<details>
  <summary>The value and its types must be **Serializable**</summary>

The value returned by `.get()` must be **serializable**. Valid types include:

* `string`, `number`, `boolean`
* Arrays or plain objects whose values are themselves serializable
* Nested `null` values are allowed

Class instances or non-plain objects will lose their prototypes and methods when stored. Only JSON-serializable data is safe. Examples:

```ts
// Valid
type ValueType = string;
type ValueType = string | number;
type ValueType = { id: number; name: string; age: number | null };

// Invalid
type ValueType = Date;      // Loses prototype
type ValueType = null;      // Only allowed as nested value
type ValueType = Infinity;  // Not serializable
```

In short, only JSON-serializable data is safe to store.

</details>

- By default the keys _don't expire_.
- Setting the `value` to `null`, or the `expires` to `0` is the equivalent of deleting the key+value.
- Conversely, setting `expires` to `null` or `undefined` will make the value never to expire.

#### Expires

When the `expires` option is set, it can be a number (**seconds**) or a string representing some time:

```js
// Valid "expire" values:
0 - expire immediately (AKA delete it)
0.1 - expire after 100ms*
60 * 60 - expire after 1h
3_600 - expire after 1h
"10s" - expire after 10 seconds
"2minutes" - expire after 2 minutes
"5d" - expire after 5 days
```

\* not all stores support sub-second expirations, notably Redis and Cookies don't, so it's safer to always use an integer or an amount larger than 1s. There will be a note in each store for this.

These are all the units available:

> "ms", "millisecond", "s", "sec", "second", "m", "min", "minute", "h", "hr", "hour", "d", "day", "w", "wk", "week", "b" (month), "month", "y", "yr", "year"

### .add()

Create a value in the store with an auto-generated key. Will return a promise that resolves with the key when the value has been saved. The value needs to be serializable:

```ts
const key:string = await store.add(
  value: any,
  options?: { expires?: number|string; prefix?: string }
);

const key1 = await store.add("Hello World");
const key2 = await store.add(["my", "grocery", "list"], { expires: "1h" });
const key3 = await store.add({ name: "Francisco" }, { expires: 60 * 60 });
```

The value and options are similar to [`.set()`](#set), except for the lack of the first argument, since `.add()` automatically generates the key.

The default key is 24 AlphaNumeric characters (upper+lower case), however this can change if you are using a `.prefix()` or some adapters might generate it differently (only custom adapters can do that right now).

Some adapters will generate their own key, e.g. you can connect to a SQL client that does auto-incremental integers (always casted to `string` since a `key` is always a string in Polystore).

<details>
  <summary>Key Generation details</summary>

The default key will be 24 AlphaNumeric characters (including upper and lower case) generated with random cryptography to make sure it's unguessable, high entropy and safe to use in most contexts like URLs, queries, etc. We use [`nanoid`](https://github.com/ai/nanoid/) with a custom dictionary, so you can check the entropy [in this dictionary](https://zelark.github.io/nano-id-cc/) by removing the "\_" and "-", and setting it to 24 characters.

Here is the safety: "If you generate 1 million keys/second, it will take ~14 million years in order to have a 1% probability of at least one collision."

</details>

The main reason why `.add()` exists is to allow it to work with the prefix seamlessly:

```js
const session = store.prefix("session:");

// Creates a key with the prefix (returns only the key)
const key1 = await session.add("value1");
// "c4ONlvweshXPUEy76q3eFHPL"

console.log(await session.keys()); // on the "session" store
// ["c4ONlvweshXPUEy76q3eFHPL"]
// 
console.log(await store.keys()); // on the ROOT store
// ["session:c4ONlvweshXPUEy76q3eFHPL"]
```

Remember that [substores with `.prefix()`](#prefix) behave as if they were an independent store, so when adding, manipulating, etc. a value you should treat the key as if it had no prefix. This is explained in detail in the [.prefix()](#prefix) documentation.

### .has()

Check whether the key:value is available in the store and not expired:

```ts
await store.has(key: string);

if (await store.has("cookie-consent")) {
  loadCookies();
}
```

In many cases, internally the check for `.has()` is the same as `.get()`, so if you are going to use the value straight away it's usually better to just read it:

```js
const val = await store.get("key1");
if (val !== null) { ... }
```

An example of an exception of the above is when you use it as a cache, then you can write code like this:

```js
// First time for a given user does a network roundtrip, while
// the second time for the same user gets it from cache
async function fetchUser(id) {
  if (!(await store.has(id))) {
    const { data } = await axios.get(`/users/${id}`);
    await store.set(id, data, { expires: "1h" });
  }
  return store.get(id);
}
```

An example with a prefix:

```js
const session = store.prefix("session:");

// These three perform the same operation internally
const has1 = await session.has("key1");
const has2 = await store.prefix("session:").has("key1");
const has3 = await store.has("session:key1");
```

### .del()

Remove a single key from the store and return the key itself:

```ts
const key = await store.del(key: string);
```

It will ignore the operation if the key or value don't exist already (but won't throw). The API makes it easy to delete multiple keys at once:

```js
const keys = ["key1", "key2"];
await Promise.all(keys.map((key) => store.del(key)));
console.log("done");
```

An example with a prefix:

```js
const session = store.prefix("session:");

// These three perform the same operation internally
await session.del("key1");
await store.prefix("session:").del("key1");
await store.del("session:key1");
```

### _Iterator_

You can iterate over the whole store with an async iterator:

```js
for await (const [key, value] of store) {
  console.log(key, value);
}
```

This is very useful for performance reasons since it will retrieve the data sequentially, avoiding blocking the client while retrieving it all at once. The main disadvantage is if you keep writing data asynchronously while the async iterator is running.

You can also iterate on a subset of the entries with `.prefix()` (the prefix is stripped from the key here, see [.`prefix()`](#prefix)):

```js
const session = store.prefix("session:");
for await (const [key, value] of session) {
  console.log(key, value);
}

// Same as this (both have the prefix stripped):

for await (const [key, value] of store.prefix("session:")) {
  console.log(key, value);
}
```

There are also methods to retrieve all the keys, values, or entries at once below, but those [have worse performance](#performance).

### .keys()

Get all the keys in the store as a simple array of strings:

```js
await store.keys();
// ["keyA", "keyB", "keyC", ...]
```

If you want to filter for a particular prefix, use `.prefix()`, which will return the values with the keys with that prefix (the keys have the prefix stripped!):

```js
const sessions = await store.prefix("session:").keys();
// ["keyA", "keyB"]
```

> We ensure that all the keys returned by this method are _not_ expired, while discarding any potentially expired key. See [**expirations**](#expirations) for more details.

### .values()

Get all the values in the store as a simple array with all the values:

```js
await store.values();
// ["valueA", "valueB", { hello: "world" }, ...]
```

If you want to filter for a particular prefix, use `.prefix()`, which will return the values with the keys with that prefix:

```js
const sessions = await store.prefix("session:").values();
// A list of all the sessions

const companies = await store.prefix("company:").values();
// A list of all the companies
```

> We ensure that all the values returned by this method are _not_ expired, while discarding any potentially expired key. See [**expirations**](#expirations) for more details.

### .entries()

Get all the entries (key:value tuples) in the store:

```js
const entries = await store.entries();
// [["keyA", "valueA"], ["keyB", "valueB"], ["keyC", { hello: "world" }], ...]
```

It's in the same format as `Object.entries(obj)`, so it's an array of [key, value] tuples.

If you want to filter for a particular prefix, use `.prefix()`, which will return the entries that have that given prefix (the keys have the prefix stripped!):

```js
const sessionEntries = await store.prefix('session:').entries();
// [["keyA", "valueA"], ["keyB", "valueB"]]
```

> We ensure that all of the entries returned by this method are _not_ expired, while discarding any potentially expired key. See [**expirations**](#expirations) for more details.

### .all()

Get all of the entries (key:value) in the store as an object:

```ts
const obj = await store.all();
// { keyA: "valueA", keyB: "valueB", keyC: { hello: "world" }, ... }
```

It's in the format of a normal key:value object, where the object key is the store's key and the object value is the store's value.

If you want to filter for a particular prefix, use `.prefix()`, which will return the object with only the keys that have that given prefix (stripping the keys of the prefix!):

```js
const sessionObj = await store.prefix('session:').all();
// { keyA: "valueA", keyB: "valueB" }
```

> We ensure that all of the entries returned by this method are _not_ expired, while discarding any potentially expired key. See [**expirations**](#expirations) for more details.


### .clear()

Remove all data from the current store and resets it to the original state:

```js
await store.clear();
```

If called on a `.prefix()` substore, only keys with that prefix are removed:

```ts
const sessions = store.prefix("session:");

await sessions.clear();
// removes only session:* keys
```

### .prune()

> [!IMPORTANT]
> For stores with native expiration (Redis, Cloudflare KV, etc.), `.prune()` usually does nothing because the underlying client already removes expired keys automatically.

Remove only expired records from the store.

```ts
await store.prune();
```

This method is only useful for stores that do not support native expiration (such as Map, localStorage, files, etc.). In those cases expired records are hidden by the API but may still exist internally until they are removed.

Calling `.prune()` scans the store and deletes all expired entries.

This operation is O(n) and should typically be run in a scheduled job or maintenance task rather than on every request.

### .close()

Close the connection (if any) from the adapter:

```js
await store.close();
```

### .prefix()

Creates **a new instance** of the Store, _with the same adapter_ as you provided, but now any key you read, write, etc. will be passed with the given prefix to the adapter. You only write `.prefix()` once and then don't need to worry about any prefix for any method anymore, it's all automatic. You don't need to await for it:

```js
const store = kv(new Map());
const session = store.prefix("session:");
```

> There's [an in-depth explanation about Substores](#substores) that is very informative for production usage.

Then all of the operations will be converted internally to add the prefix when reading, writing, etc:

```js
const session = store.prefix("session:");
const val = await session.get("key1"); // store.get('session:key1');
await session.set("key2", "some data"); // store.set('session:key2', ...);
const exists = await session.has("key3"); // store.has('session:key3');
await session.del("key4"); // store.del('session:key4');
await session.keys(); // store.keys(); + filter
// ['key1', 'key2', ...]   Note no prefix here
await session.clear(); // delete only keys with the prefix
for await (const [key, value] of session) {
  console.log(key, value);
}
```

Different adapters have better/worse support for substores, and in some cases some operations might be slower. This should be documented on each adapter's documentation (see below). As an alternative, you can always create two different stores instead of a substore:

```js
// Two in-memory stores
const store = kv(new Map());
const session = kv(new Map());

// Two file-stores
const users = kv(`file://${import.meta.dirname}/users.json`);
const books = kv(`file://${import.meta.dirname}/books.json`);
```

The main reason this is not stable is because [_some_ store engines don't allow for atomic deletion of keys given a prefix](https://stackoverflow.com/q/4006324/938236). While we do still clear them internally in those cases, that is a non-atomic operation and it could have some trouble if some other thread is reading/writing the data _at the same time_.

### .expires()

Create a substore with a different default expiration time.

```ts
const store = kv(new Map());   // No expiration
const cache = store.expires("10min");  // 10 min expiration
await cache.set("a", "b");  // 10 mins
await cache.set("c", "e", { expires: '5s' });  // 5 seconds, overwrites it
```

> There's [an in-depth explanation about Expirations](#expirations) that is very informative for production usage.

But applied automatically to all writes in the substore. Explicit expiration always overrides the default:

```ts
await cache.set("a", "b", { expires: "1h" });
```

You can combine it with .prefix():

```ts
const sessions = store.prefix("session:").expires("1day");
```

## Adapters

An adapter is the library that manages the low-level store operations. For example, the Redis adapter, or the browser's `localStorage` API. In some exceptions it's just a string and we do a bit more work on Polystore, like with `"cookie"` or `"file:///users/me/data.json"`.

Polystore provides a unified API you can use `Promises`, `expires` and `.prefix()` even with those stores that do not support these operations natively.

Quick overview:

| Adapter | Runtime | Persistence | Native expiration | Notes |
|---|---|---|---|---|
| [Memory](#memory) | Node.js + Browser | ❌ | ❌ | Great for tests and ephemeral caches |
| [Local Storage](#local-storage) | Browser | ✅ | ❌ | Persistent browser storage |
| [Session Storage](#session-storage) | Browser | ❌ | ❌ | Cleared when tab/session ends |
| [Cookies](#cookies) | Browser | ✅ | ✅ | Browser-side cookies |
| [Local Forage](#local-forage) | Browser | ✅ | ❓ | Better capacity than localStorage |
| [Redis](#redis) | Node.js | ✅ | ✅ | Good distributed cache backend |
| [SQLite](#sqlite) | Node.js | ✅ | ❌ | Simple local persistence |
| [Fetch API](#fetch-api) | Node.js + Browser | ❓ | ❓ | Bring your own API |
| [File](#file) | Node.js | ✅ | ❌ | Single JSON file store |
| [Folder](#folder) | Node.js | ✅ | ❌ | One-file-per-key store |
| [Cloudflare KV](#cloudflare-kv) | Cloudflare | ✅ | ✅ | Edge-native KV |
| [Level](#level) | Node.js | ✅ | ❌ | Uses Level ecosystem |
| [Etcd](#etcd) | Node.js | ✅ | ✅ | Distributed KV |
| [Postgres](#postgres) | Node.js | ✅ | ❌ | Table-backed KV |

While you can keep a reference to the underlying adapter and access it directly, we strongly recommend to only access it through `polystore`, since we might add custom serialization and extra properties for e.g. expiration time:

```js
const map = new Map();
const store = kv(map);

// Works as expected
await store.set("a", "b");
console.log(await store.get("a"));

// DON'T DO THIS; this will break the app since we apply more
// advanced serialization to the values stored in memory
map.set("a", "b");
console.log(await store.get("a")); // null, the value is silently unreadable
```


### Memory

An in-memory KV store, with promises and expiration time:

```js
import kv from "polystore";

const store = kv(new Map());

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

<details>
  <summary>Why use polystore with `new Map()`?</summary>

These benefits are for wrapping Map() with polystore:

- **Expiration**: you can now set lifetime to your values so that they are automatically evicted when the time passes. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("key1", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With plain Map
const data = new Map();
data.set("key1", { name: "Francisco" });
// Expiration not supported
```

### Local Storage

The traditional localStorage that we all know and love, this time with a unified API, and promises:

```js
import kv from "polystore";

const store = kv(localStorage);

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

Same limitations as always apply to localStorage, if you think you are going to use too much storage try instead our integration with [Local Forage](#local-forage)!

<details>
  <summary>Why use polystore with `localStorage`?</summary>

These benefits are for wrapping localStorage with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Expiration**: you can now set lifetime to your values so that they are automatically evicted when the time passes. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("key1", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With localStorage
const serialValue = JSON.stringify({ name: "Francisco" });
localStorage.set("key1", serialValue);
// Expiration not supported
```

### Session Storage

Same as localStorage, but now for the session only:

```js
import kv from "polystore";

const store = kv(sessionStorage);

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

<details>
  <summary>Why use polystore with `sessionStorage`?</summary>

These benefits are for wrapping sessionStorage with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Expiration**: you can now set lifetime to your values so that they are automatically evicted when the time passes. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("key1", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With sessionStorage
const serialValue = JSON.stringify({ name: "Francisco" });
sessionStorage.set("key1", serialValue);
// Expiration not supported
```

### Cookies

Supports native browser cookies, including setting the expire time:

```js
import kv from "polystore";

const store = kv("cookie"); // just a plain string

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

It is fairly limited for how powerful cookies are, but in exchange it has the same API as any other method or KV store. It works with browser-side Cookies (no http-only).

> Note: the cookie expire resolution is in the seconds, so times shorter than 1 second like `expires: 0.02` (20 ms) don't make sense for this storage method and won't properly save them.

<details>
  <summary>Why use polystore with `cookies`?</summary>

These benefits are for wrapping cookies with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

### Local Forage

Supports localForage (with any driver it uses) so that you have a unified API. It also _adds_ the `expires` option to the setters!

```js
import kv from "polystore";
import localForage from "localforage";

const store = kv(localForage);

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

<details>
  <summary>Why use polystore with `localForage`?</summary>

These benefits are for wrapping localStorage with polystore:

- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

### Redis

Supports the official Node Redis Client. Pass the client and Polystore connects it automatically:

```js
import kv from "polystore";
import { createClient } from "redis";

const store = kv(createClient());

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

You don't need to call `.connect()`, but a client you already connected (or are connecting) works too.

> Note: the Redis client expire resolution is in the seconds, so times shorter than 1 second like `expires: 0.02` (20 ms) don't make sense for this storage method and won't properly save them.

<details>
  <summary>Why use polystore with `Redis`?</summary>

These benefits are for wrapping Redis with polystore:

- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>



### SQLite

Supports both **`bun:sqlite`** and **`better-sqlite3`** directly. Pass an already-opened database instance to `kv()` and Polystore will use the `kv` table to store keys, values, and expirations:

> [!IMPORTANT]
> The table `kv` will be created if it doesn't already exist

```js
import kv from "polystore";
import Database from "better-sqlite3";
// Or: import Database from "bun:sqlite";

const db = new Database("data.db")
const store = kv(db);

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

<details>
  <summary>Why use polystore with `SQLite`?</summary>

These benefits apply when wrapping a SQLite DB with polystore:

- **Intuitive expirations**: specify expiration times like `10min` or `2h` without manual date handling.
- **Substores**: use prefixes to isolate sets of keys cleanly.
- **Simple persistence**: full on-disk durability with a minimal driver.

</details>

#### SQLite schema

This is the required schema:

```sql
CREATE TABLE kv (
  id TEXT PRIMARY KEY,
  value TEXT,
  expires_at INTEGER
);
```

You can create these with failsafes to make it much easier to initialize:

```js
db.exec(`
  CREATE TABLE IF NOT EXISTS kv (
    id TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    expires_at INTEGER
  )
`);
db.exec(
  `CREATE INDEX IF NOT EXISTS idx_kv_expires_at ON kv (expires_at)`,
);
```

#### SQLite expirations

If `expires` is provided, Polystore will convert it to a timestamp and persist it in `expires_at`. We handle reading/writing rows and expiration checks.

Expired rows remain in the table unless you delete them manually. To avoid having stale data that is not used anymore, it's recommended you set a periodic check and clear expired records manually.

There's many ways of doing this, but a simple/basic one is this:

```js
// Clear expired keys once every 10 minutes
setInterval(() => {
  db.prepare(`DELETE FROM kv WHERE expires_at < ?`).run(Date.now());
}, 10 * 60 * 1000);
```

Note that Polystore is self-reliant and won't have any problem even if you don't set that script, it will never render a stale record. It's just for both your convenience and privacy reasons.





### Fetch API

Calls an API to get/put the data:

```js
import kv from "polystore";

const store = kv("https://kv.example.com/");

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

> Note: the API client expire resolution is in seconds, so times shorter than 1 second like `expires: 0.02` (20 ms) don't make sense for this storage method and won't properly save them.

> Note: see the [reference implementation in src/server.js](https://github.com/franciscop/polystore/blob/master/src/server.js)


### File

Treat a JSON file in your filesystem as the source for the KV store. Pass it an absolute `file://` url or a `new URL("file://...")` instance:

```js
import kv from "polystore";

// Path is "/Users/me/project/cache.json"
const store = kv("file:///Users/me/project/cache.json");

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

> Note: an extension is needed, to disambiguate with ["folder"](#folder)

You can also create multiple stores:

```js
// Paths need to be absolute, but you can use process.cwd() to make
// it relative to the current process:
const store1 = kv(`file://${process.cwd()}/cache.json`);
const store2 = kv(`file://${import.meta.dirname}/data.json`);
```

You can also pass a `URL` instance:

```js
const store1 = kv(new URL(`file://${process.cwd()}/cache.json`));
```

<details>
  <summary>Why use polystore with a file?</summary>

These benefits are for wrapping a file with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Expiration**: you can now set lifetime to your values so that they are automatically evicted when the time passes. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("key1", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With native file managing
const file = './data/users.json';
const str = await fsp.readFile(file, "utf-8");
const data = JSON.parse(str);
data["key1"] = { name: "Francisco" };
const serialValue = JSON.stringify(data);
await fsp.writeFile(file, serialValue);
// Expiration not supported (and error handling not shown)
```

### Folder

Treat a single folder in your filesystem as the store, where each key is a file:

```js
import kv from "polystore";

const store = kv("file:///Users/me/project/data/");

await store.set("key1", "Hello world", { expires: "1h" });
// Writes "./data/key1.json"
console.log(await store.get("key1"));
// "Hello world"
```

> Note: the ending slash `/` is needed, to disambiguate with ["file"](#file)

You can also create multiple stores:

```js
// Paths need to be absolute, but you can use `process.cwd()` to make
// it relative to the current process, or `import.meta.dirname`:
const store1 = kv(`file://${process.cwd()}/cache/`);
const store2 = kv(`file://${import.meta.dirname}/data/`);
```

The folder is created if it doesn't exist. When a key is deleted, the corresponding file is also deleted. The data is serialized as JSON, with a meta wrapper to store the expiration date.


You can also pass a `URL` instance:

```js
const store1 = kv(new URL(`file://${process.cwd()}/cache/`));
```

<details>
  <summary>Why use polystore with a folder?</summary>

These benefits are for wrapping a folder with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Expiration**: you can now set lifetime to your values so that they are automatically evicted when the time passes. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("key1", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With native folder
const file = './data/user/key1.json';
const serialValue = JSON.stringify({ name: "Francisco" });
await fsp.writeFile(file, serialValue);
// Expiration not supported (and error handling not shown)
```

### Cloudflare KV

Supports the official Cloudflare's KV stores. Follow [the official guide](https://developers.cloudflare.com/kv/get-started/), then load it like this:

```js
import kv from "polystore";

export default {
  async fetch(request, env, ctx) {
    const store = kv(env.YOUR_KV_NAMESPACE);

    await store.set("key1", "Hello world", { expires: "1h" });
    console.log(await store.get("key1"));
    // "Hello world"

    return new Response("My response");
  },
};
```

It expects that you pass the namespace from Cloudflare straight as a `kv()` argument. This is unfortunately not available outside of the `fetch()` method.

<details>
  <summary>Why use polystore with Cloudflare's KV?</summary>

These benefits are for wrapping Cloudflare's KV with polystore:

- **Data structures**: with Polystore you can pass more complex data structures and we'll handle the serialization/deserialization.
- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>

```js
// GOOD - with polystore
await store.set("user", { name: "Francisco" }, { expires: "2days" });

// COMPLEX - With native Cloudflare KV
const serialValue = JSON.stringify({ name: "Francisco" });
const twoDaysInSeconds = 2 * 24 * 3600;
await env.YOUR_KV_NAMESPACE.put("user", serialValue, {
  expirationTtl: twoDaysInSeconds,
});
```

### Level

Support [the Level ecosystem](https://github.com/Level/level), which is itself composed of modular methods:

```js
import kv from "polystore";
import { Level } from "level";

const store = kv(new Level("example", { valueEncoding: "json" }));

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

You will need to set the `valueEncoding` to `"json"` for the store to work as expected.

<details>
  <summary>Why use polystore with Level?</summary>

These benefits are for wrapping Level with polystore:

- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).

</details>

```js
// GOOD - with polystore
await store.set("user", { hello: 'world' }, { expires: "2days" });

// With Level:
?? // Just not possible
```

### Etcd

Connect to Microsoft's Etcd Key-Value store:

```js
import kv from "polystore";
import { Etcd3 } from "etcd3";

const store = kv(new Etcd3());

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

You'll need to be running the etcd store for this to work as expected.

<details>
  <summary>Why use polystore with Etcd?</summary>

These benefits are for wrapping Etcd with polystore:

- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).
- **Substores**: you can also create substores and manage partial data with ease. [Details about substores](#prefix).

</details>


### Postgres

Use PostgreSQL with the `pg` library as a key-value store:

```js
import kv from "polystore";
import { Client } from "pg";

const client = new Client({ connectionString: process.env.DATABASE_URL });
const store = kv(client);

await store.set("key1", "Hello world", { expires: "1h" });
console.log(await store.get("key1"));
// "Hello world"
```

Polystore connects the client automatically (a client you already connected works too) and initializes the schema: it creates the `kv` table and expiration index if they do not exist yet, and does not fail if they already exist.

Required schema (auto-created by Polystore):

```sql
CREATE TABLE IF NOT EXISTS kv (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_kv_expiresAt
  ON kv ("expiresAt");
```

The default table name is `kv`. Key prefixes still work as normal key namespaces:

```js
const sessions = store.prefix("session:");
const cache = store.prefix("cache:");

await sessions.set("user123", { name: "Alice" });
// Stored key in Postgres: "session:user123"
```

This keeps a single table while preserving namespace-style grouping through prefixed keys.

<details>
  <summary>Why use polystore with Postgres?</summary>

These benefits are for wrapping Postgres with polystore:

- **Unified API**: use the same API across all your storage backends.
- **Database-backed persistence**: leverage your existing database for key-value storage.
- **Table-based substores**: `.prefix()` maps to different tables for optimal query performance.
- **Intuitive expirations**: use plain English to specify the expiration time like `10min`. [Expirations](#expirations).

</details>

### Custom store

Please see the [creating a store](#creating-a-store) section for all the details!

## Plugins

Polystore has easy plugins to drop into popular frameworks and auth libraries. Each one has a runnable example in the [`examples/`](https://github.com/franciscop/polystore/tree/master/examples) folder.

### Express

> [Full example →](https://github.com/franciscop/polystore/tree/master/examples/express)

Use any Polystore-compatible store as an [express-session](https://github.com/expressjs/session) store:

```js
import session from "express-session";
import expressStore from "polystore/express";

app.use(session({
  secret: "my-secret",
  store: expressStore(),
}));
```

By default it uses an in-memory `Map`, which is fine for development. For production, pass any Polystore adapter:

```js
import { createClient } from "redis";
// `npm install polystore`
import expressStore from "polystore/express";

const store = expressStore(createClient());

app.use(session({ secret: "my-secret", store }));
```

Any adapter works: Redis, Postgres, SQLite, file-based, etc. Session TTL is read automatically from `cookie.originalMaxAge` so you don't need to configure it separately.

Use `.prefix()` to namespace sessions, for example in a multi-tenant app:

```js
const store = expressStore(createClient());

app.use((req, res, next) => {
  req.sessionStore = store.prefix(`tenant:${req.params.tenant}:`);
  next();
});
```

### Hono Sessions

> [Full example →](https://github.com/franciscop/polystore/tree/master/examples/hono-sessions)

Use any Polystore-compatible store as a [hono-sessions](https://github.com/jcs224/hono_sessions) store:

```js
import { Hono } from "hono";
import { sessionMiddleware } from "hono-sessions";
import kv from "polystore/hono-sessions";

const store = kv();

const app = new Hono();
app.use("*", sessionMiddleware({
  store,
  encryptionKey: process.env.SESSION_KEY,
  expireAfterSeconds: 3600,
}));
```

By default it uses an in-memory `Map`. For production, pass any Polystore adapter:

```js
import { createClient } from "redis";
import kv from "polystore/hono-sessions";

const store = kv(createClient());

app.use("*", sessionMiddleware({
  store,
  encryptionKey: process.env.SESSION_KEY,
  expireAfterSeconds: 3600,
}));
```

Session TTL is derived automatically from `expireAfterSeconds`: hono-sessions writes it to `_expire` on the session data, and Polystore uses it to set the underlying store TTL for automatic cleanup.

Use `.prefix()` to namespace sessions per tenant:

```js
const store = honoStore(createClient());

app.use("*", (c, next) => {
  const tenant = c.req.param("tenant");
  return sessionMiddleware({
    store: store.prefix(`tenant:${tenant}:`),
    encryptionKey: process.env.SESSION_KEY,
  })(c, next);
});
```


### Better Auth

> [Full example →](https://github.com/franciscop/polystore/tree/master/examples/better-auth)

Use any Polystore-compatible store as the [`secondaryStorage`](https://www.better-auth.com/docs/concepts/database#secondary-storage) for [Better Auth](https://better-auth.com). No database required, Polystore handles session caching and token storage:

```js
import { betterAuth } from "better-auth";
import betterAuthStorage from "polystore/better-auth";

export const auth = betterAuth({
  secondaryStorage: betterAuthStorage(),  // in-memory by default
  emailAndPassword: { enabled: true },
});
```

For production, swap in any Polystore adapter:

```js
import { createClient } from "redis";

secondaryStorage: betterAuthStorage(createClient())
```

Use `.prefix()` to namespace keys in a shared store:

```js
secondaryStorage: betterAuthStorage(createClient()).prefix("auth:")
```

### Axios Cache Interceptor

> [Full example →](https://github.com/franciscop/polystore/tree/master/examples/axios-cache-interceptor)

Use any Polystore-compatible store as the cache storage for [axios-cache-interceptor](https://axios-cache-interceptor.js.org/):

```js
import axios from "axios";
import { setupCache } from "axios-cache-interceptor";
import axiosCacheStorage from "polystore/axios-cache-interceptor";

const http = setupCache(axios, {
  storage: axiosCacheStorage(),  // in-memory by default
});

// First request hits the network, second is served from cache
const { data } = await http.get("https://api.example.com/users");
await http.get("https://api.example.com/users"); // cached
```

For production, swap in any Polystore adapter:

```js
import { createClient } from "redis";
import axiosCacheStorage from "polystore/axios-cache-interceptor";

const http = setupCache(axios, {
  storage: axiosCacheStorage(createClient()),
});
```

Use `.prefix()` to namespace cache keys in a shared store:

```js
const http = setupCache(axios, {
  storage: axiosCacheStorage(createClient()).prefix("api-cache:"),
});
```

Cache TTL is derived automatically from each response's cache headers (via `Cache-Control: max-age`, `Expires`, etc.) so you don't need to configure it separately. The cache entry is stored with a matching expiration so backends like Redis will evict it automatically.

### fch

[Fch](https://www.npmjs.com/package/fch) is a lightweight fetch wrapper that uses Polystore natively for caching. Pass any Polystore store as the `cache` option and GET responses are cached automatically:

```js
import fch from "fch";
import kv from "polystore";

const api = fch.create({
  baseUrl: "https://api.example.com",
  cache: kv(new Map(), { expires: "1h" }),
});

await api.get("/users"); // fetched from network, stored in cache
await api.get("/users"); // served from cache
```

Swap the backend without changing anything else:

```js
import { createClient } from "redis";

const api = fch.create({
  cache: kv(createClient(), { expires: "10min" }),
});
```

You can override or skip the cache per request:

```js
const shortCache = kv(new Map(), { expires: "30s" });

api.get("/realtime", { cache: null });         // skip cache
api.get("/prices", { cache: shortCache });      // use a different cache
```


### @server/next

Use a Polystore store to persist your own data in [@server/next](https://www.npmjs.com/package/@server/next) route handlers:

```ts
import kv from "polystore";
import server from "@server/next";

const notes = kv(new Map()).prefix("note:");

export default server()
  .get("/notes/:id", async (ctx) => {
    return (await notes.get(ctx.url.params.id)) ?? 404;
  })
  .put("/notes/:id", async (ctx) => {
    await notes.set(ctx.url.params.id, ctx.body, { expires: "1d" });
    return 204;
  });
```

Replace the `Map` with any other adapter, like Redis, to keep the data across restarts.


## Guides

### Performance

> TL;DR: if you only use the item operations (add, set, get, has, del) and your adapter supports expiration natively, you have nothing to worry about! Otherwise, please read on.

While all of our stores support `expires`, `.prefix()` and group operations, the nature of those makes them to have different performance characteristics.

**Expires** we polyfill expiration when the underlying client library does not support it. The impact on read/write operations and on data size of each key should be minimal. However, it can have a big impact in storage size, since the expired keys are not evicted automatically. Expired keys remain in the datastore and could create some old-data issues. This is **especially important where sensitive data is involved**! To fix this, the easiest way is calling `await store.prune();` on a cron job and that should evict all of the old keys (this operation is O(n) though, so not suitable for calling it on EVERY API call, see the next point).

**Group operations** are mostly intended for small datasets, for one-off scripts or for dev purposes, since by their own nature they can _never_ be high performance in the general case. But this is normal if you think about traditional DBs, reading a single record by its ID is O(1), while reading all of the IDs in the DB into an array is going to be O(n). Same applies with polystore.

**Substores** when dealing with a `.prefix()` substore, the same applies. Item operations should see no performance degradation from `.prefix()`, but group operations follow the above performance considerations. Some engines might have native prefix support, so performance in those is better for group operations in a substore than the whole store. But in general you should consider `.prefix()` as a convenient way of classifying your keys and not as a performance fix for group operations.

### Expirations

> Warning: if an adapter doesn't support expiration natively, we will hide expired keys on the API calls for a nice DX, but _old data might not be evicted automatically_. See [the notes in Performance](#performance) for details on how to work around this.

We unify all of the adapters' diverse expiration methods into a single, easy one with `expires` (**seconds** | string):

```js
// in-memory store
const store = kv(new Map());
await store.set("a", "b", { expires: "1s" });

// These checks of course work:
console.log(await store.keys()); // ['a']
console.log(await store.has("a")); // true
console.log(await store.get("a")); // 'b'

// Make sure the key is expired
await delay(2000); // 2s

// The group methods also ignore expired keys
console.log(await store.keys()); // []
console.log(await store.has("a")); // false
console.log(await store.get("a")); // null
```

These can be set with natural language, or a single number for the seconds:

```js
// Valid "expire" values:
0 - expire immediately (AKA delete it)
0.1 - expire after 100ms*
60 * 60 - expire after 1h
3_600 - expire after 1h
"10s" - expire after 10 seconds
"2minutes" - expire after 2 minutes
"5d" - expire after 5 days
```

These are all the units available:

> "ms", "millisecond", "s", "sec", "second", "m", "min", "minute", "h", "hr", "hour", "d", "day", "w", "wk", "week", "b" (month), "month", "y", "yr", "year"

This is great because with polystore we do ensure that if a key has expired, it doesn't show up in `.keys()`, `.entries()`, `.values()`, `.has()` or `.get()`.

#### Eviction

However, in some stores this does come with some potential performance disadvantages. For example, both the in-memory example above and localStorage _don't_ have a native expiration/eviction process, so we have to store that information as metadata, meaning that even to check if a key exists we need to read and decode its value. For one or few keys it's not a problem, but for large sets this can become an issue.

For other stores like Redis this is not a problem, because the low-level operations already do them natively, so we don't need to worry about this for performance at the user-level. Instead, Redis and cookies have the problem that they only have expiration resolution at the second level. Meaning that 800ms is not a valid Redis expiration time, it has to be 1s, 2s, etc.

These details are explained in the respective adapter information.

### Substores

> There's some [basic `.prefix()` API info](#prefix) for everyday usage, this section is the in-depth explanation.

What `.prefix()` does is it creates **a new instance** of the Store, _with the same adapter_ as you provided, but now any key you read, write, etc. will be passed with the given prefix to the adapter. The issue is that support from the underlying adapters is inconsistent.

When dealing with large or complex amounts of data in a KV store, sometimes it's useful to divide them by categories. Some examples might be:

- You use KV as a cache, and have different categories of data.
- You use KV as a session store, and want to differentiate different kinds of sessions.
- You use KV as a primary data store, and have different types of datasets.

For these and more situations, you can use `.prefix()` to simplify your life further.

### Extending a store

A store is a plain instance, so you can attach your own methods to it with `Object.assign()`. Build them on the store's API, or go straight to the underlying client when it can do better; here `count()` is a single SQL query instead of an O(n) scan of the keys:

```js
import kv from "polystore";
import { Client } from "pg";

const client = new Client({ connectionString: process.env.DATABASE_URL });
const store = kv(client, { prefix: "user:" });

export const users = Object.assign(store, {
  list: async () => await store.values(),
  count: async () => {
    const { rows } = await client.query(
      `SELECT COUNT(*) FROM kv
       WHERE id LIKE 'user:%' AND (expires_at IS NULL OR expires_at > NOW())`,
    );
    return Number(rows[0].count);
  },
});

await users.count(); // your method, a single COUNT(*) query
await users.get("abc"); // the full API still works
```

Note how the raw query needs to handle what polystore normally handles for you: the `user:` prefix and skipping the expired rows. The [table layout of each SQL adapter](#postgres) is documented in its section.

TypeScript infers the intersection on its own, so `users.count()` is typed as `Promise<number>` and the regular methods keep their types, with no extra annotations.

> [!WARNING]
> Derived stores do not inherit your methods: `.prefix()` and `.expires()` create a new instance from the underlying adapter, so `store.prefix("a:").count` is `undefined`. Extend _after_ deriving, e.g. `Object.assign(kv(client).expires("1w"), {...})`, and don't derive from an extended store expecting the extras to follow.

### Error Handling

Polystore methods return promises and surface errors from the underlying client. A good rule of thumb is to treat errors in three categories:

1. **Connectivity/runtime errors**  
   Network/database/filesystem/client runtime failures (for example Redis unavailable, failed fetch, permission denied on files).

2. **Data/serialization errors**  
   Invalid JSON payloads, invalid value encoding, or data that was written outside Polystore and cannot be decoded with its metadata expectations.

3. **Usage/configuration errors**  
   Invalid adapter setup, invalid URLs/paths, or unsupported operations in a specific runtime.

Recommended patterns:

- Use `try/catch` around all write/read operations in production paths.
- Prefer returning safe fallbacks for cache-like usage (`null`, stale response, or refetch).
- Log enough context (`adapter type`, `key`, operation name) without logging sensitive values.
- For remote adapters, consider retry/backoff only for transient failures.
- Call `.close()` during shutdown when the adapter supports it.

Example:

```js
const key = `user:${userId}`;

try {
  const cached = await store.get(key);
  if (cached) return cached;

  const fresh = await fetchUserFromAPI(userId);
  await store.set(key, fresh, { expires: "10min" });
  return fresh;
} catch (err) {
  console.error("polystore error", { key, err });
  return fetchUserFromAPI(userId);
}
```

### Creating a store

To create a store, you define a class with these properties and methods:

```ts
class MyClient {
  // The store's `.type`; declare it `as const` in TS and `store.type`
  // is narrowed to this exact literal
  TYPE = "MYSTORE";

  // One switch with two names, set either (or both, if they agree) to `true`:
  // values then reach your adapter untouched, exactly as the user passed
  // them, and YOU handle any expiration (`.set()` receives it as a
  // `null` or `number` of seconds). When `false` (the default), polystore
  // manages expiration by wrapping every value as `{ value, expires }`
  RAW = false; // "my adapter stores values as-is"
  HAS_EXPIRATION = false; // "my client expires values natively"

  // Mandatory methods
  get (key): Promise<any>;
  set (key, value, null|number): Promise<null>;

  // Optional; without it, the group methods of the store throw when called
  iterate(prefix): AsyncIterator<[string, any]>

  // Optional item methods (for optimization or customization)
  add (prefix, data, null|number): Promise<string>;
  has (key): Promise<boolean>;
  del (key): Promise<null>;

  // Optional group methods
  entries (prefix): Promise<[string, any][]>;
  keys (prefix): Promise<string[]>;
  values (prefix): Promise<any[]>;
  clear (prefix): Promise<null>;

  // Optional misc methods
  connect (): Promise<null>;
  close (): Promise<null>;
}
```

Note that this is NOT the public API, it's the internal **adapter** API. It's simpler than the public API since we do some of the heavy lifting as an intermediate layer (e.g. for the adapter, the `expires` will always be a `null` or `number`, never `undefined` or a `string`), but also it differs from polystore's public API, like `.add()` has a different signature, and the group methods all take a explicit prefix.

Only `.get()` and `.set()` are mandatory, so backends that cannot list their keys (like memcached) can still be adapters. Without `.iterate()`, all of the single-key methods work normally (including expiration and prefixes), while the group methods (`.keys()`, `.values()`, `.entries()`, `.all()`, `.clear()` and the iterator) throw when called, unless you define their native counterparts.

**Connect**: define `.connect()` for any setup that has to finish before the store can be used, like opening a connection or creating a table. Polystore calls it once per adapter and every method waits for it, so substores created with `.prefix()` share the same setup:

```js
class MyClient {
  connect = async () => {
    // Only connect if the user hasn't already, since kv() also
    // accepts a client that is already connected or connecting
    if (!this.lib.isOpen) await this.lib.connect();
  };
}
```

**Expires**: if you set the `HAS_EXPIRATION = true`, then you are indicating that the adapter WILL manage the lifecycle of the data. This includes all methods, for example if an item is expired, then its key should not be returned in `.keys()`, it's value should not be returned in `.values()`, and the method `.has()` will return `false`. The good news is that you will always receive the option `expires`, which is either `null` (no expiration) or a `number` indicating the **seconds** for the key/value to will expire.

**Raw**: `RAW = true` is the same switch as `HAS_EXPIRATION = true` under a different name, for adapters where the point is the data shape rather than the lifecycle: your methods receive and return the values exactly as the user passed them, with no `{ value, expires }` wrapper. Use it when the adapter maps values onto something with its own structure, like the columns of a database table. Setting `RAW` and `HAS_EXPIRATION` to different values throws.

**Prefix**: we manage the `prefix` as an invisible layer on top, you only need to be aware of it in the `.add()` method, as well as in the group methods:

```js
// What the user of polystore does:
const store = await kv(adapter).prefix("hello:").prefix("world:");

// User calls this, then the adapter is called with that:
const value = await store.get("a");
// adapter.get("hello:world:a");

// User calls this, then the adapter is called with that:
for await (const [key, value] of store) {}
// adapter.iterate("hello:world:");
```

> Note: all of the _group methods_ that return keys, should return them **with the prefix**:

```js
adapter.keys = (prefix) => {
  // Filter the keys, and return them INCLUDING the prefix!
  return Object.keys(subStore).filter((key) => key.startsWith(prefix));
};
```

While the signatures are different, you can check each entries on the output of Polystore API to see what is expected for the methods of the adapter to do, e.g. `.clear()` will remove all of the items that match the prefix (or everything if there's no prefix).



## Examples

### Plain Object adapter

This is the simplest a store can be, a getter and a setter. Do not use it literally since it behaves the same as the already-supported `new Map()`, only use it as the base for your own adapters:

```js
const dataSource = {};

class MyClient {
  get(key) {
    return dataSource[key];
  }

  // No need to stringify it or anything for a plain object storage
  set(key, value) {
    dataSource[key] = value;
  }

  // We strongly suggest you add *iterate() as well, see below
}
```

We don't set `HAS_EXPIRATION` to true since plain objects do NOT support expiration natively. When the property is missing, polystore treats it as falsy and will manage all the expirations as a layer on top of the data. We could be more explicit and set it to `HAS_EXPIRATION = false`, but it's not needed in this case.

### Adding iteration

A store with only `.get()` and `.set()` supports every single-key method (`.get()`, `.set()`, `.add()`, `.has()`, `.del()`), including expiration and prefixes, but the group methods (`.keys()`, `.values()`, `.entries()`, `.all()`, `.clear()` and the iterator) throw when called. Add `.iterate()` whenever your backend can list its keys, which is almost always:

```js
class MyClient {
  // ... .get() and .set() as above

  // Filter them by the prefix, note that `prefix` will always be a string
  *iterate(prefix) {
    for (const [key, value] of Object.entries(dataSource)) {
      if (key.startsWith(prefix)) {
        yield [key, value];
      }
    }
  }
}
```

Polystore builds every group method on top of it, so this one generator is enough. If your backend can do better than a full scan, you can also define `.keys()`, `.values()`, `.entries()` or `.clear()` natively and they will be used instead.

### Custom ID generation

You might want to provide your custom key generation algorithm, which I'm going to call `customId()` for example purposes. The only place where `polystore` generates IDs is in `add`, so you can provide your adapter with a custom generator:

```js
class MyAdapter {

  // Add the opt method .add() to have more control over the ID generation
  async add (prefix, data, expires) {
    const id = customId();
    const key = prefix + id;
    return this.set(key, data, expires);
  }

  //
  async set (...) {
    // ...
  }
}
```

That way, when using the store, you can simply use `.add()` to generate it:

```js
import kv from "polystore";

const store = kv(MyClient);
const id = await store.add({ hello: "world" });
// this is your own custom id
const id2 = await store.prefix("hello:").add({ hello: "world" });
// this is `hello:{your own custom id}`
```

### Serializing the data

If you need to serialize the data before storing it, you can do it within your custom adapter. Here's an example of how you can handle data serialization when setting values:

```js
class MyAdapter {
  get(key) {
    const data = dataSource[key];
    return data ? JSON.parse(data) : null;
  }

  set(key, value) {
    dataSource[key] = JSON.stringify(value);
  }

  *iterate(prefix) {
    for (const [key, value] of Object.entries(dataSource)) {
      if (key.startsWith(prefix) && value) {
        yield [key, JSON.parse(value)];
      }
    }
  }
}
```

### Cloudflare API calls

In this example on one of my projects, I needed to use Cloudflare's REST API since I didn't have access to any KV store I was happy with on Netlify's Edge Functions. So I created it like this:

> Warning: this code snippet is an experimental example and hasn't gone through rigorous testing as the rest of the library, so please treat with caution.

```js
const {
  CLOUDFLARE_ACCOUNT,
  CLOUDFLARE_NAMESPACE,
  CLOUDFLARE_EMAIL,
  CLOUDFLARE_API_KEY,
} = process.env;

const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT}/storage/kv/namespaces/${CLOUDFLARE_NAMESPACE}`;
const headers = {
  "X-Auth-Email": CLOUDFLARE_EMAIL,
  "X-Auth-Key": CLOUDFLARE_API_KEY,
};

class CloudflareCustom {
  HAS_EXPIRATION = true;

  async get(key) {
    const res = await fetch(`${baseUrl}/values/${key}`, { headers });
    if (res.status === 404) return null; // It does not exist
    const data = await (res.headers.get("content-type").includes("json")
      ? res.json()
      : res.text());
    if (!data) return null;
    return JSON.parse(data);
  }

  async set(key, body, { expires }) {
    const expiration = expires ? `expiration_ttl=${expires}&` : "";
    await fetch(`${baseUrl}/values/${key}?${expiration}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(body),
    });
    return key;
  }

  async keys(prefix) {
    const res = await fetch(`${baseUrl}/keys`, { headers });
    const data = await res.json();
    return data.result
      .map((it) => it.name)
      .filter((key) => key.startsWith(prefix));
  }

  async *iterate(prefix) {
    const keys = await this.keys(prefix);

    // A list of promises. Requests them all in parallel, but will start
    // yielding them as soon as they are available (in order)
    const pairs = keys.map(async (key) => [key, await this.get(key)]);
    for (let prom of pairs) {
      const pair = await prom;
      // Some values could have been nullified from reading of the keys to
      // reading of the value
      if (!pair[1]) continue;
      yield await pair;
    }
  }
}

const store = kv(CloudflareCustom);
```

It's lacking a few things, so make sure to adapt to your needs, but it worked for my very simple cache needs.

### Simple cache

I've used Polystore in many projects as a simple cache. With `fetch()`, it's fairly easy:

```ts
async function getProductInfo(id: string) {
  const cached = await store.get(id);
  if (cached) return cached;

  const res = await fetch(`https://some-url.com/products/${id}`);
  const data = await res.json();

  await store.set(id, data, { expires: "10days" });
  return data;
}
```

You can store either the raw data, or the processed data. Depending on whether the processing is sync or async, and the data size of the raw vs processing data, we pick one or the other.



### Memoizing a function

The cache above is a pattern, so it's worth writing once as a helper. We can create a simple `memo()` helper to make our lifes easier:

```js
const cache = kv(new Map());
const getUser = memo(fetchUser, cache);

await getUser("u1"); // calls fetchUser("u1") and saves the result
await getUser("u1"); // from the store, no call
await getUser.del("u1"); // forget that one
```

This `memo()` wraps any async function, so its results are read from the store when they are there, and computed and saved when they are not:

```js
// Reads from the store when possible, calls fn() and saves it when not
export const memo = (fn, store) => {
  const running = new Map();

  const memoized = async (...args) => {
    const id = JSON.stringify(args);

    const cached = await store.get(id);
    if (cached !== null) return cached;

    // Two calls with the same arguments share a single fn() call
    if (running.has(id)) return running.get(id);

    const call = (async () => {
      const value = await fn(...args);
      // A nullish value is indistinguishable from a miss, so skip it
      if (value !== null && value !== undefined) await store.set(id, value);
      return value;
    })().finally(() => running.delete(id));

    running.set(id, call);
    return call;
  };

  // Forget a single entry, e.g. getUser.del("u1")
  memoized.del = (...args) => store.del(JSON.stringify(args));
  return memoized;
};
```

The store decides where the results live and for how long, so the helper never has to:

```js
const users = kv(client).prefix("user:").expires("10min");
const getUser = memo(fetchUser, users);

await getUser("u1"); // calls fetchUser("u1") and saves the result
await getUser("u1"); // from the store, no call
await getUser.del("u1"); // forget that one
```

A few details, all visible in the code above:

- **The key is the arguments as JSON**, so `getUser("u1")` is stored under `["u1"]`. Change that line if you want prettier keys.
- **Failures are not cached**: if `fn()` rejects then nothing is stored, so the next call retries.
- **Nullish results are not cached** either, since `.get()` cannot tell a stored `null` from a miss. To cache "this does not exist", return a sentinel like `false`.
- **Concurrent calls are shared** within the process: ten simultaneous `getUser("u1")` produce a single `fetchUser()` call. This is per process, so several instances can still call it once each.

### Dev vs Prod

With Polystore it's easy to configure your KV solution to use a different adapter in dev vs production. We've found particularly useful to use an easy-to-debug adapter in dev like [Folder](#folder) and a high-performance adapter in production like [Redis](#redis):

```ts
// store.ts
import kv from "polystore";
import { createClient } from "redis";

let store;
if (process.env.REDIS_URL) {
  console.log('kv:redis using Redis for cache data');
  store = kv(createClient(process.env.REDIS_URL));
} else {
  console.log('kv:folder using a folder for cache data');
  store = kv(`file://${process.cwd()}/data/`);
}

export default store;
```
