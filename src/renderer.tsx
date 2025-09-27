import { IRenderMime } from '@jupyterlab/rendermime-interfaces';
import { ReactWidget } from '@jupyterlab/ui-components';
import React from 'react';
import KendoGridWidget from './KendoGridWidget.js';

// This is the same mime type defined in your Python code.
const MIME_TYPE = 'application/vnd.kendogrid.v1+json';

/**
 * A React widget for rendering Kendo Grids.
 * It implements IRenderMime.IRenderer to be used by the Mime Renderer Factory.
 */

interface KendoGridPayload {
  data: any[];
  schema: Record<string, string>;
  columns: string[];
}

class KendoGridRendererWidget
  extends ReactWidget
  implements IRenderMime.IRenderer
{
  // private _data: any[] = [];
  private _payload: KendoGridPayload = { data: [], schema: {}, columns: [] };
  private _mimeType: string;

  constructor(options: IRenderMime.IRendererOptions) {
    super();
    this._mimeType = options.mimeType;
    this.addClass('jp-KendoGrid-renderer');
  }

  /**
   * The renderModel method is required by the IRenderer interface.
   * It is called by JupyterLab to render the data from the kernel.
   *
   * @param model The data model from the kernel.
   */
  async renderModel(model: IRenderMime.IMimeModel): Promise<void> {
    this._payload = model.data[this._mimeType] as unknown as KendoGridPayload;
    this.update();
    return Promise.resolve();
  }

  /**
   * The React render method.
   */
  render(): JSX.Element {
    // If data hasn't been loaded yet, render a placeholder.
    if (!this._payload || !this._payload.data || this._payload.data.length === 0) {
      return <div>Waiting for data...</div>;
    }
    return (
      <KendoGridWidget
        data={this._payload.data}
        schema={this._payload.schema}
        columns={this._payload.columns}
      />
    );
  }
}

/**
 * A Mime Renderer Factory for Kendo Grids.
 */
export const rendererFactory: IRenderMime.IRendererFactory = {
  safe: true,
  mimeTypes: [MIME_TYPE],
  createRenderer: options => new KendoGridRendererWidget(options),
};
