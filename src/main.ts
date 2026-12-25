import './ui/style.css'
import { App } from './ui/app.ts'
import { layout } from './ui/layout.ts'

layout()
try {
  new App()
} catch (error) {
  console.error(error)
  document.body.innerHTML = '<div class="failure"><h1>3D Scratch could not start</h1><p>Check that WebGL is enabled in your browser and reload the page.</p></div>'
}
