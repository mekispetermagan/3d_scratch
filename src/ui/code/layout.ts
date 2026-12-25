import { el } from '../layout.ts'
import { modal } from '../dialogs.ts'

export function resizePanel() {
  const grip = el('divider')
  const resize = (width: number) => document.body.style.setProperty('--split', width + 'px')
  grip.onpointerdown = e => grip.setPointerCapture(e.pointerId)
  grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId)) resize(e.clientX) }
  grip.ondblclick = () => document.body.style.removeProperty('--split')
  grip.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.stopPropagation()
      resize(el('coding').offsetWidth + (e.key === 'ArrowRight' ? 24 : -24))
    }
  }
}

export function codeGuide() {
  modal('Programming the stage', `
    <p>Choose the stage or a sprite. Drag an Events block into the workspace, then snap commands below it. Drop a round reporter into a value or a hexagon into a condition. Click a reporter to see its value, or click a stack to try it on its own.</p>
    <p>Every green flag stack starts together. Loops normally yield once per turn at 30 frames per second. Keyboard and click events work while the project runs.</p>
    <p>On Pinebrook Island, press <b>Space</b> to launch a bee clone, or <b>B</b> to build stairs. Select Fox or Bee to see their scripts.</p>
    <p><b>Stop</b> removes clones and freezes the result. <b>Restore</b> returns to editing. <b>Keep</b> applies changes as one undoable edit.</p>
    <p>Use <b>Looks</b> to switch backdrops. <b>Fill box</b> in Voxels changes the cells between two corners, including the corners. Choose Air to erase.</p>
    <p>Type the same name to share a global variable, list or message. Local data belongs to each sprite or clone. My Blocks uses a named definition, a matching run block and inputs A and B. Check <b>run without frame advancement</b> to skip automatic loop delays. Explicit waits still pause the script.</p>
    <p>Drag blocks back to the palette to remove them. Use Ctrl Z to undo. Double-click the divider to reset its position.</p>`)
}
