import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from '@jupyterlab/application';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { rendererFactory } from './renderer.js';

// Import the theme CSS to ensure it's bundled.
// import '@progress/kendo-theme-default/dist/all.css';

/**
 * The Mime Renderer plugin.
 */
const mimePlugin: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-kendo-grid:plugin',
  description: 'A JupyterLab Mime Renderer for Kendo Grids.',
  autoStart: true,
  requires: [IRenderMimeRegistry],
  activate: (app: JupyterFrontEnd, rendermime: IRenderMimeRegistry) => {
    console.log('JupyterLab Kendo Grid Mime Renderer is activated!');

    // Add our custom renderer to the registry.
    // The rank determines precedence if multiple renderers can handle the same mime type.
    rendermime.addFactory(rendererFactory, 0);
  },
};

export default mimePlugin;
