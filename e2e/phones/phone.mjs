// One simulated phone: its own jsdom window and storage, running the real app. Used by run.mjs and breaks.mjs.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { JSDOM, VirtualConsole } from 'jsdom'

const APP = fs.readFileSync(fileURLToPath(new URL('./.build/app.js', import.meta.url)), 'utf8')
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const errors = []

export class Phone {
  constructor(name, storage = {}) {
    this.name = name
    this.calls = []
    this.boot(storage)
  }
  boot(storage) {
    const vc = new VirtualConsole()
    vc.on('jsdomError', (e) => /not implemented/i.test(e.message) || errors.push(`${this.name}: ${e.message} ${e.cause?.stack ?? ''}`))
    vc.on('error', (...a) => errors.push(`${this.name}: ${a.join(' ').slice(0, 400)}`))
    this.dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc })
    const w = (this.w = this.dom.window)
    for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    w.scrollTo = () => {}
    w.fetch = (u, o) => {
      const url = String(u?.url ?? u)
      if (!url.startsWith('http://127.0.0.1')) return Promise.reject(new TypeError('Failed to fetch')) // no outside services in the test
      this.calls.push(url)
      if (this.offline) return Promise.reject(new TypeError('Failed to fetch'))
      if (this.hang?.test(url)) return new Promise((_, no) => o?.signal?.addEventListener('abort', () => no(new DOMException('The operation was aborted.', 'AbortError')))) // no answer, ever
      // The request arrives but the answer gets lost on the way back.
      if (this.loseAnswers?.test(url)) return fetch(u, o).then(() => Promise.reject(new TypeError('Failed to fetch')))
      if (this.slow?.test(url)) return fetch(u, o).then((r) => sleep(this.slowMs ?? 800).then(() => r))
      return fetch(u, o)
    }
    w.Element.prototype.scrollIntoView = () => {}
    Object.assign(w, { Headers, Request, Response, TextEncoder, TextDecoder, structuredClone, AbortController })
    w.WebSocket = class {
      constructor() {
        setTimeout(() => this.onclose?.({ code: 1000 }), 0)
      }
      close() {}
      send() {}
    }
    w.eval(APP)
  }
  storage() {
    return Object.fromEntries(Object.entries(this.w.localStorage))
  }
  /** Close and open the app again on the same phone. */
  reopen() {
    const s = this.storage()
    this.w.close()
    this.boot(s)
  }
  text() {
    return this.w.document.body.textContent
  }
  async see(t, ms = 6000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (t instanceof RegExp ? t.test(this.text()) : this.text().includes(t)) return
      await sleep(25)
    }
    throw new Error(`${this.name}: never saw "${t}". Screen: ${this.text().slice(0, 900)}`)
  }
  find(t) {
    const d = this.w.document
    const all = [...d.querySelectorAll('button, a')].filter((b) => !b.disabled)
    const label = (b) => b.getAttribute('aria-label') ?? ''
    return all.find((b) => b.textContent.trim() === t || label(b) === t) ?? all.find((b) => b.textContent.includes(t) || label(b).includes(t))
  }
  async tap(t, ms = 6000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      const b = this.find(t)
      if (b) {
        b.click()
        await sleep(40)
        return
      }
      await sleep(25)
    }
    throw new Error(`${this.name}: no button "${t}". Screen: ${this.text().slice(0, 900)}`)
  }
  async type(label, v) {
    const end = Date.now() + 5000
    while (Date.now() < end) {
      const l = [...this.w.document.querySelectorAll('label.field')].find((x) => x.querySelector('span')?.textContent.includes(label))
      const i = l?.querySelector('input, textarea')
      if (i) {
        const proto = i.tagName === 'TEXTAREA' ? this.w.HTMLTextAreaElement : this.w.HTMLInputElement
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(i, v)
        i.dispatchEvent(new this.w.Event('input', { bubbles: true }))
        await sleep(15)
        return
      }
      await sleep(25)
    }
    throw new Error(`${this.name}: no field "${label}". Screen: ${this.text().slice(0, 500)}`)
  }
  /** What realtime does on a real phone: something changed, look again. */
  async refresh() {
    this.w.dispatchEvent(new this.w.Event('online'))
    await sleep(250)
  }
  async signUp(email) {
    await this.type('Email', email)
    await this.type('Password', 'not-a-real-one')
    await this.tap('Create account')
  }
  async address() {
    await this.type('Landmark', 'Blue gate next to the church')
    await this.tap('Save address')
  }
}
