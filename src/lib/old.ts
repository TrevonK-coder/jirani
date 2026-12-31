// Small stand-ins for things older Android web engines (from about Chrome 70) lack but our libraries use.
// Import this first. Newer phones already have them, so nothing changes there.

const add = (on: object, name: string, value: unknown) => {
  if (!(name in on)) Object.defineProperty(on, name, { value, writable: true, configurable: true })
}

function at(this: ArrayLike<unknown>, n: number) {
  const i = Math.trunc(n) || 0
  return this[i < 0 ? this.length + i : i]
}
const TypedArray = Object.getPrototypeOf(Uint8Array) as { prototype: object }
for (const proto of [Array.prototype, String.prototype, TypedArray.prototype]) add(proto, 'at', at)

add(Object, 'hasOwn', (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k))

add(Object, 'fromEntries', (pairs: Iterable<[PropertyKey, unknown]>) => {
  const o: Record<PropertyKey, unknown> = {}
  for (const [k, v] of pairs) o[k] = v
  return o
})

add(Promise, 'allSettled', (all: Iterable<unknown>) =>
  Promise.all(
    Array.from(all, (p) =>
      Promise.resolve(p).then(
        (value) => ({ status: 'fulfilled', value }),
        (reason: unknown) => ({ status: 'rejected', reason }),
      ),
    ),
  ),
)

add(Element.prototype, 'replaceChildren', function (this: Element, ...next: (Node | string)[]) {
  while (this.lastChild) this.removeChild(this.lastChild)
  this.append(...next)
})

add(window, 'globalThis', window)
