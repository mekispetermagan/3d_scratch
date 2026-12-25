// Production smoke test. Use the existing Chrome installation, an isolated
// profile and a private DevTools pipe. No network debugging endpoint is opened.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'

await mkdir('.local', { recursive: true })
const temp = await mkdtemp(resolve('.local/browser-'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const browser = spawn(process.env.CHROME_BIN || 'google-chrome', [
  '--headless', '--disable-background-networking', '--disable-sync', '--no-first-run',
  '--disable-component-update', '--disable-dev-shm-usage', '--disable-breakpad',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--remote-debugging-pipe', '--user-data-dir=' + temp, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, HOME: temp, TMPDIR: temp } })

const pending = new Map()
const errors = []
let id = 0, sessionId, buffer = '', diagnostics = ''
browser.stderr.on('data', data => { diagnostics += data })
browser.on('error', err => { diagnostics += err.message })
browser.stdio[4].setEncoding('utf8')
browser.stdio[4].on('data', data => {
  const parts = (buffer + data).split('\0')
  buffer = parts.pop()
  for (const part of parts) {
    const reply = JSON.parse(part)
    if (reply.method === 'Runtime.exceptionThrown') errors.push(reply.params.exceptionDetails)
    if (reply.id) {
      pending.get(reply.id)?.(reply)
      pending.delete(reply.id)
    }
  }
})

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const token = ++id
    const timeout = setTimeout(() => reject(new Error(method + ' timed out. ' + diagnostics.slice(-1000))), 10000)
    pending.set(token, reply => {
      clearTimeout(timeout)
      if (reply.error) reject(new Error(reply.error.message))
      else resolve(reply.result)
    })
    browser.stdio[3].write(JSON.stringify({ id: token, method, params, sessionId }) + '\0')
  })
}

async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true })
  assert.equal(response.exceptionDetails, undefined)
  return response.result.value
}

async function until(expression) {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return
    await wait(100)
  }
  assert.fail('Timed out waiting for ' + expression + ' ' + JSON.stringify(errors))
}

async function click(x, y, button = 'left') {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 })
  }
}

async function press(action) {
  const point = await evaluate(`(()=>{
    const button=document.querySelector('[data-action="${action}"]')
    if (!button || button.disabled) return
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    return [r.x+r.width/2,r.y+r.height/2]
  })()`)
  assert.ok(point, 'Missing button ' + action)
  await click(...point)
}

async function key(code, key, windowsVirtualKeyCode) {
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode })
  }
}

async function point(selector, label = '') {
  return evaluate(`(()=>{
    const nodes=Array.from(document.querySelectorAll('${selector}'))
    const r=nodes.find(node=>!'${label}' || node.textContent==='${label}').getBoundingClientRect()
    return [r.left + r.width/2, r.top + r.height/2]
  })()`)
}

async function importFile(file) {
  const { root } = await send('DOM.getDocument')
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#file' })
  await send('DOM.setFileInputFiles', { nodeId, files: [file] })
}

async function downloaded(file) {
  for (let i = 0; i < 50; i++) {
    const bytes = await readFile(file).catch(() => null)
    if (bytes) return bytes
    await wait(100)
  }
  assert.fail('Download missing ' + file)
}

async function testTransform() {
  const clean = "!document.title.startsWith('•')"
  const closed = "!document.querySelector('#transform-panel')"
  const blocked = "document.querySelector('[data-action=apply-box]').disabled"
  const status = "document.querySelector('#transform-status').innerText"
  const size = "document.querySelector('#new-size').innerText"
  const edit = (name, value) => evaluate(`(() => {
    const field = document.querySelector('[name="${name}"]')
    field.value = ${value}
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)

  await press('select:0')
  await press('edit')
  await press('transform')
  assert.ok(await evaluate(blocked))
  await edit('move-0', -4)
  assert.ok(await evaluate(blocked))
  await press('boundary:crop')
  assert.equal(await evaluate(status), '24 voxels will be discarded.')
  await press('fit-box')
  assert.ok(await evaluate(size + ".endsWith('9 × 11 × 11')"))
  await key('Escape', 'Escape', 27)
  await until(closed)
  assert.ok(await evaluate(clean))

  await press('transform')
  await edit('low-1', -1)
  assert.ok(await evaluate(blocked))
  assert.match(await evaluate(status), /origin/)
  await press('reset-box')
  await press('boundary:extend')
  await edit('move-0', -4)
  await edit('high-1', 3)
  assert.ok(await evaluate(size + ".endsWith('14 × 15 × 14')"))
  assert.equal(await evaluate(status), 'All voxels kept')
  assert.ok(await evaluate(clean))
  await press('apply-box')
  await until(closed)
  await until("document.querySelector('#details small').innerText==='14 × 15 × 14'")
  assert.equal(await evaluate("document.querySelector('[data-origin=\"0\"]').value"), '7')
  await press('undo')
  assert.ok(await evaluate(clean))
  assert.equal(await evaluate("document.querySelector('#details small').innerText"), '13 × 12 × 14')
  await press('back')
  await press('stage')
  await press('transform')
  assert.ok(await evaluate("!document.querySelector('[data-action=\"boundary:extend\"], [data-action=fit-box]')"))
  await edit('move-2', 128)
  assert.ok(await evaluate(blocked))
  await press('boundary:crop')
  assert.match(await evaluate(status), /will be discarded/)
  await press('cancel-box')
  await until(closed)
  assert.ok(await evaluate(clean))
  console.log('Chrome passed: transform preview, fit, cropping, extension, controls, cancel and undo.')
}

async function testAssets() {
  const rows = "document.querySelectorAll('#scene .row').length"
  const outfits = "document.querySelectorAll('.outfit').length"
  const menu = "document.querySelector('#asset-menu').matches(':popover-open')"
  const context = async action => {
    await click(...await point('[data-action="' + action + '"]'), 'right')
    await until(menu)
  }
  await context('select:0')
  await press('asset-duplicate')
  await until(rows + '===5')
  assert.equal(await evaluate("document.querySelector('.row.active strong').textContent"), 'Fox copy')
  await context('select:0')
  await press('asset-save')
  const sprite = resolve(temp, 'Fox.3dsprite')
  await downloaded(sprite)
  assert.ok(await evaluate("document.title.startsWith('•')"))
  await press('undo')
  await importFile(sprite)
  await until(rows + '===5')
  assert.equal(await evaluate("document.querySelector('.row.active strong').textContent"), 'Fox 2')
  await context('wear:1')
  await press('asset-save')
  const costume = resolve(temp, 'Sit.3dcostume')
  await downloaded(costume)
  await importFile(costume)
  await until(outfits + '===3')
  assert.equal(await evaluate("document.querySelector('#context').innerText"), 'Sit 2')
  await press('transform')
  await press('turn-box:1')
  await press('apply-box')
  await until("!document.querySelector('#transform-panel')")
  await until("document.querySelector('#details small').innerText==='14 × 12 × 13'")
  await press('undo')
  await until("document.querySelector('#details small').innerText==='13 × 12 × 14'")
  await press('undo')
  await press('undo')
  await press('stage')
  await press('new-backdrop')
  await evaluate("document.querySelector('form').requestSubmit()")
  await until(outfits + '===2')
  await press('manage:backdrop')
  await press('asset-rename')
  await evaluate("document.querySelector('input[name=name]').value='Night';document.querySelector('form').requestSubmit()")
  await until("document.querySelector('.outfit[aria-pressed=true]').innerText==='Night'")
  await press('manage:backdrop')
  await press('asset-save')
  const backdrop = resolve(temp, 'Night.3dbackdrop')
  await downloaded(backdrop)
  await importFile(backdrop)
  await until(outfits + '===3')
  await press('undo')
  await press('backdrop:0')
  await press('transform')
  await press('flip-box:0')
  await press('apply-box')
  await until("!document.querySelector('#transform-panel')")
  await press('undo')
  await press('save')
  const saved = resolve(temp, 'Pinebrook Island.3dscratch')
  const bytes = await downloaded(saved)
  const offset = 9 + bytes.readUInt32LE(5)
  const meta = JSON.parse(bytes.toString('utf8', 9, offset))
  assert.equal(meta.activeBackdrop, 0)
  assert.equal(meta.backdrops[1].name, 'Night')
  assert.equal(meta.sprites.length, 3)

  // Exercise the real Scratch fields and palette with an imported program.
  meta.name = 'Block test'
  meta.scripts = [
    { x: 30, y: 40, blocks: [{ op: 'define', args: ['build'] },
      { op: 'fill', args: [62, 10, 52, 65, 12, 55, '4'] }] },
    { x: 30, y: 340, blocks: [{ op: 'flag' }, { op: 'backdrop', args: ['Night'] }] },
    { x: 30, y: 530, blocks: [{ op: 'onBackdrop', args: ['Night'] }, { op: 'call', args: ['build', '1', '0'] }] },
    { x: 30, y: 720, blocks: [{ op: 'backdrop', args: ['Elsewhere'] }] },
  ]
  const head = Buffer.from(JSON.stringify(meta))
  bytes.writeUInt32LE(head.length, 5)
  await writeFile(saved, Buffer.concat([bytes.subarray(0, 9), head, bytes.subarray(offset)]))
  await importFile(saved)
  await until("document.title.startsWith('Block test')")
  await press('code')
  const canvas = '#blocks .blocklySvg .blocklyBlockCanvas'
  const checkbox = canvas + ' .voxel_define .blocklyCheckboxField'
  await until("!!document.querySelector('" + checkbox + "')")
  await click(...await point(checkbox))
  await until("document.title.startsWith('•')")
  assert.equal(await evaluate("document.body.classList.contains('playing')"), false)
  await press('flag')
  await until("document.querySelector('#properties').innerText.includes('Night')")
  await until("Number(document.querySelector('#clock').innerText.split(' ')[1])>=2")
  await press('keep')
  await press('build')
  await press('save')
  const updated = await downloaded(resolve(temp, 'Block test.3dscratch'))
  const start = 9 + updated.readUInt32LE(5)
  const kept = JSON.parse(updated.toString('utf8', 9, start))
  assert.equal(kept.scripts[0].blocks[0].fast, true)
  assert.deepEqual(kept.scripts[0].blocks[1], meta.scripts[0].blocks[1])
  assert.equal(kept.scripts[3].blocks[0].args[0], 'Elsewhere')
  assert.equal(kept.activeBackdrop, 1)
  assert.equal(updated[start + 128 ** 3 + (65 * 128 + 12) * 128 + 55], 4)
  await press('new')
  await press('example')
  await rm(saved)
  console.log('Chrome passed: asset menus, downloads, imports, transforms, fast procedures, fill and backdrops.')
}

async function testProgramming() {
  const panel = '#blocks .blocklySvg .blocklyBlockCanvas'
  const repeat = panel + ' .control_repeat .math_number text'
  const displayed = `document.querySelector('${repeat}')?.textContent`
  const detached = `document.querySelectorAll('${panel} > .voxel_step').length`
  const clock = "document.querySelector('#clock')?.textContent"
  await press('code')
  await until("document.querySelector('#blocks .blocklyFlyout .event_whenstageclicked')")
  await press('select:0')
  await until(displayed + "==='5'")
  assert.equal(await evaluate("document.title.startsWith('•')"), false)
  await click(...await point(repeat))
  await until("document.activeElement.classList.contains('blocklyHtmlInput')")
  await send('Input.insertText', { text: '7' })
  await key('Enter', 'Enter', 13)
  await until("document.title.startsWith('•')")
  await press('undo')
  await until(displayed + "==='5'")
  await press('redo')
  await until(displayed + "==='7'")

  // Drag from the real flyout into an empty part of the workspace.
  const [x, y] = await point('#blocks .blocklyFlyout .voxel_step text', 'move')
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
  for (let i = 1; i <= 8; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i * 62, y: y + i * 37, button: 'left', buttons: 1 })
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 496, y: y + 296, button: 'left', clickCount: 1 })
  await until(detached + '===1')
  await wait(150)
  await click(...await point(panel + ' > .voxel_step text', 'move'))
  await until(clock + "?.startsWith('Frame')")
  await until("document.querySelector('#properties').textContent.includes('Z 50')")
  await press('restore')
  await press('stage')
  await until("document.querySelector('#blocks .blocklyFlyout .event_whenstageclicked')")
  assert.equal(await evaluate("!!document.querySelector('#blocks .blocklyFlyout .voxel_step')"), false)
  await press('select:1')
  await until("document.querySelector('#blocks .blocklySvg .control_start_as_clone')")
  await click(...await point(panel + ' .voxel_frame text'))
  await until("document.querySelector('.valueReportBox')?.textContent==='0'")
  await press('flag')
  await until(clock + "?.startsWith('Frame')")
  await key('Space', ' ', 32)
  await until(clock + "?.includes('1 clone')")
  await press('stop')
  await until(clock + "?.startsWith('Stopped')")
  await press('restore')
  await press('select:0')
  await until(displayed + "==='7'")
  assert.equal(await evaluate(detached), 1)
  await press('flag')
  await key('KeyB', 'b', 66)
  await until(`Number((${clock} || '').split(' ')[1]) >= 50`)
  await press('keep')
  await press('build')
  await press('save')
  const file = resolve(temp, 'Pinebrook Island.3dscratch')
  const bytes = await downloaded(file)
  const length = bytes.readUInt32LE(5)
  const meta = JSON.parse(bytes.toString('utf8', 9, 9 + length))
  assert.equal(meta.sprites[0].scripts[0].blocks[1].body[0].args[0], 7)
  assert.equal(meta.sprites[0].scripts.length, 3)
  assert.equal(bytes[9 + length + (73 * 128 + 21) * 128 + 48], 4)
  assert.equal(meta.sprites.length, 3)
  await press('new')
  await evaluate("document.querySelector('form').requestSubmit()")
  await until("document.querySelectorAll('#scene .row').length===1")
  await importFile(file)
  await until("document.querySelectorAll('#scene .row').length===4")
  await press('select:0')
  await press('code')
  await until(displayed + "==='7'")
  assert.equal(await evaluate(detached), 1)
  await press('build')
  assert.equal(await evaluate("document.title.startsWith('•')"), false)
  await press('new')
  await press('example')
  await rm(file)
  console.log('Chrome passed: Code, drag, edit, undo/redo, events, clones, keep, restore and saved scripts.')
}

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await send('Runtime.enable')
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temp })
  await send('Emulation.setDeviceMetricsOverride', { width: 1380, height: 880, mobile: false, deviceScaleFactor: 1 })
  await send('Page.navigate', { url: server.resolvedUrls.local[0] })
  await until("document.querySelectorAll('#scene .row').length===4")
  await testTransform()
  await testAssets()
  await testProgramming()
  await press('select:0')
  await press('rotate:1')
  await press('wear:1')
  await press('edit')
  await press('palette')
  await press('material:20')
  await press('back')
  await press('sprite')
  await evaluate("document.querySelector('form').requestSubmit()")
  await until("document.querySelector('#context')?.innerText==='Costume 1'")
  await click(538, 452, 'right')
  await until("document.querySelector('.outfits img')")
  await press('undo')
  await until("!document.querySelector('.outfits img')")
  await press('redo')
  await until("document.querySelector('.outfits img')")
  await press('back')

  await press('scripts')
  await press('run:2')
  await until("document.querySelector('#state')?.innerText==='Preview finished'")
  await press('keep')
  await press('undo')
  await press('redo')
  await press('save')
  const file = resolve(temp, 'Pinebrook Island.3dscratch')
  const bytes = await downloaded(file)
  const meta = JSON.parse(bytes.toString('utf8', 9, 9 + bytes.readUInt32LE(5)))
  assert.equal(meta.sprites.length, 4)
  assert.equal(meta.sprites[0].active, 1)
  assert.equal(bytes.subarray(-4096).filter(id => id === 20).length, 1)
  await press('new')
  await evaluate("document.querySelector('form').requestSubmit()")
  await until("document.querySelectorAll('#scene .row').length===1")
  await importFile(file)
  await until("document.querySelectorAll('#scene .row').length===5")
  await press('select:1')
  await press('cameras')
  await press('mode:follow')
  await press('scripts')
  await press('run:3')
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key: 'PageUp', code: 'PageUp' })
  }
  await wait(550)
  await press('keep')
  await until("document.querySelector('[data-position=\"1\"]').value==='21'")
  await press('undo')
  await until("document.querySelector('[data-position=\"1\"]').value==='20'")
  await press('cameras')
  await press('mode:fly')
  await until("document.pointerLockElement?.id==='view'")
  await evaluate("document.exitPointerLock()")
  await until("!document.pointerLockElement")
  assert.deepEqual(errors, [])
  console.log('Chrome passed: sprites, costumes, placement, undo/redo, script, save/open, flight.')
} finally {
  server.httpServer.close()
  if (browser.pid && browser.exitCode === null && !browser.signalCode) {
    const closed = new Promise(resolve => browser.once('exit', resolve))
    browser.kill()
    await closed
  }
  await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
