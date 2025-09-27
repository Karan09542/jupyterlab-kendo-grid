import React, { useEffect } from 'react';
import {
  Grid,
  GridColumn as Column,
  GridCustomCellProps,
  GridSelectionChangeEvent,
  GridPageChangeEvent
} from '@progress/kendo-react-grid';
import { GridHelper } from './GridHelper';
import '../style/index.css';

export interface KendoGridWidgetProps {
  data: any[];
  schema: Record<string, string>;
  columns: string[];
}
type KendoColumnType = 'text' | 'numeric' | 'date' | 'boolean' | 'json';
const detectColumnType = (value: any, schemaType?: string): KendoColumnType => {
  if (schemaType) {
    switch (schemaType) {
      case 'float64':
      case 'int64':
        return 'numeric';
      case 'bool':
        return 'boolean';
      case 'datetime64[ns]':
        return 'date';
      case 'object':
        return Array.isArray(value) || typeof value === 'object'
          ? 'json'
          : 'text';
      default:
        return 'text';
    }
  }

  // fallback detection when schemaType is missing
  if (value == null) return 'text';
  if (typeof value === 'number') return 'numeric';
  if (value instanceof Date) return 'date';
  if (typeof value === 'boolean') return 'boolean';
  if (Array.isArray(value) || typeof value === 'object') return 'json';

  if (typeof value === 'string') {
    const dateRegex =
      /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
    if (dateRegex.test(value.trim())) {
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) return 'date';
    }
  }

  return 'text';
};
const KendoGridWidget: React.FC<KendoGridWidgetProps> = ({
  data: originalData,
  schema,
  columns
}) => {
  const [cellEnabled, setCellEnabled] = React.useState(true);
  const [selectionMode, setSelectionMode] = React.useState<
    'single' | 'multiple'
  >('multiple');

  const selectableSettings = React.useMemo(
    () => ({
      enabled: true,
      drag: selectionMode === 'multiple', // only allow drag if multiple
      cell: cellEnabled,
      mode: selectionMode
    }),
    [selectionMode]
  );

  const [data, setData] = React.useState<any[]>([]); // Your data

  useEffect(() => {
    setData(originalData);
  }, [originalData]);

  type OutputFormat = 'tab' | 'csv' | 'markdown' | 'text-table';
  const [copyFormat, setCopyFormat] = React.useState<OutputFormat>('tab'); // Default to Tab
  const copyFormats = ['tab', 'csv', 'markdown', 'text-table'];

  interface CellId {
    dataIndex: number;
    colIndex: number;
  }

  interface PageState {
    skip: number;
    take: number;
  }

  const initialDataState: PageState = { skip: 0, take: 20 };
  const [page, setPage] = React.useState<PageState>(initialDataState);

  const [selectionAnchor, setSelectionAnchor] = React.useState<CellId | null>(
    null
  );
  const [selectedCells, setSelectedCells] = React.useState<
    Map<string, boolean>
  >(new Map());

  const [filter, setFilter] = React.useState<Record<string, boolean>>({
    pageable: false,
    groupable: true,
    filterable: true,
    sortable: true,
    navigatable: true
  });
  const [selectedDataItems, setSelectedDataItems] = React.useState<any[]>([]);
  const skip = filter.pageable ? page.skip : 0;

  const onSelectionChange = (event: GridSelectionChangeEvent) => {
    const { nativeEvent, startRowIndex, startColIndex, isDrag } =
      event;

    setSelectedDataItems(event.dataItems);
    if (startRowIndex === undefined || startColIndex === undefined) return;
    const currentCell = {
      dataIndex: startRowIndex,
      colIndex: startColIndex
    };
    const cellKey = `${currentCell.dataIndex}:${currentCell.colIndex}`;

    const isShift = (nativeEvent as React.MouseEvent).shiftKey;
    const isCtrl =
      (nativeEvent as React.MouseEvent).ctrlKey ||
      (nativeEvent as React.MouseEvent).metaKey;

    if (isShift && selectionAnchor) {
      // --- SHIFT-CLICK LOGIC ---
      // This part is correct and doesn't change.
      const newSelected = new Map<string, boolean>();
      const startRow = Math.min(
        selectionAnchor.dataIndex,
        currentCell.dataIndex
      );
      const endRow = Math.max(selectionAnchor.dataIndex, currentCell.dataIndex);
      const startCol = Math.min(selectionAnchor.colIndex, currentCell.colIndex);
      const endCol = Math.max(selectionAnchor.colIndex, currentCell.colIndex);

      for (let i = startRow; i <= endRow; i++) {
        for (let j = startCol; j <= endCol; j++) {
          newSelected.set(`${i}:${j}`, true);
        }
      }

      setSelectedCells(newSelected);
    } else if (isCtrl) {
      // --- CTRL-CLICK LOGIC ---
      // This part is correct and doesn't change.
      const newSelected = new Map(selectedCells);
      if (newSelected.has(cellKey)) {
        newSelected.delete(cellKey);
      } else {
        newSelected.set(cellKey, true);
      }

      setSelectedCells(newSelected);
      setSelectionAnchor(currentCell);
    } else if (isDrag && selectionAnchor) {
      // --- DRAG LOGIC (NEW) ---
      // This logic runs for every mouse movement *after* the initial click down.
      // It uses the pinned anchor to draw the rectangle.
      const newSelected = new Map<string, boolean>();
      const startRow = Math.min(
        selectionAnchor.dataIndex,
        currentCell.dataIndex
      );
      const endRow = Math.max(selectionAnchor.dataIndex, currentCell.dataIndex);
      const startCol = Math.min(selectionAnchor.colIndex, currentCell.colIndex);
      const endCol = Math.max(selectionAnchor.colIndex, currentCell.colIndex);

      for (let i = startRow; i <= endRow; i++) {
        for (let j = startCol; j <= endCol; j++) {
          newSelected.set(`${i}:${j}`, true);
        }
      }

      setSelectedCells(newSelected);
    } else {
      // --- SIMPLE CLICK LOGIC (NEW) ---
      // This runs only for a single click without Shift or Ctrl, and it is the
      // FIRST event in a drag sequence (where isDrag is false).
      const newSelected = new Map<string, boolean>();
      newSelected.set(cellKey, true);
      setSelectedCells(newSelected);
      setSelectionAnchor(currentCell); // Set the anchor for future shift-clicks or drags.
    }
  };

  const onPageChange = (event: GridPageChangeEvent) => {
    setPage(event.page);
  };
  const renderCellValue = (value: any): string => {
    // 1. Handle the null case explicitly and return the string "null"
    if (value === null) {
      return 'None';
    }

    // 2. Handle undefined as an empty string (this is usually UI noise)
    if (typeof value === 'undefined') {
      return '';
    }

    // 3. Handle other types as before
    if (Array.isArray(value)) {
      // Make sure to handle nulls inside the array
      return value.map(item => renderCellValue(item)).join(', ');
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch (e) {
        return '[Object]';
      }
    }

    return String(value);
  };

  const TruncatedCell = (props: GridCustomCellProps) => {
    const value = props.dataItem[props.field || ''];
    const displayValue = renderCellValue(value);

    const cellKey = `${props.dataIndex - skip}:${props.columnIndex}`;
    const isSelected = selectedCells.has(cellKey);
    const backgroundColor = isSelected ? '#fb9d97' : '';

    if (displayValue.length > 50) {
      return (
        <td
          {...props.tdProps}
          colSpan={1}
          title={displayValue}
          style={{
            ...props.style,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxHeight: '1.2em',
            ...(backgroundColor ? { backgroundColor } : {})
          }}
        >
          {displayValue}
        </td>
      );
    }

    return (
      <td
        {...props.tdProps}
        colSpan={props.colSpan}
        title={displayValue}
        style={{
          ...props.style,
          ...(backgroundColor ? { backgroundColor } : {})
        }}
      >
        {displayValue}
      </td>
    );
  };
  const CustomCell = (props: GridCustomCellProps) => {
    const rawValue = props.dataItem[props.field as string];
    let displayValue = rawValue;

    const cellKey = `${props.dataIndex - skip}:${props.columnIndex}`;
    const isSelected = selectedCells.has(cellKey);
    const backgroundColor = isSelected ? '#fb9d97' : '';

    if (rawValue === null) {
      displayValue = 'None';
    } else if (typeof rawValue === 'number' && Number.isNaN(rawValue)) {
      displayValue = 'NaN';
    }
    return (
      <td
        {...props.tdProps}
        style={{
          ...props.style,
          ...(backgroundColor ? { backgroundColor } : {})
        }}
        colSpan={1}
      >
        {displayValue}
      </td>
    );
  };

  const NormalCustomCell = (props: GridCustomCellProps) => {
    const cellKey = `${props.dataIndex - skip}:${props.columnIndex}`;
    const isSelected = selectedCells.has(cellKey);
    const backgroundColor = isSelected ? '#fb9d97' : '';

    const value = props.dataItem[props.field as string];
    return (
      <td
        {...props.tdProps}
        colSpan={1}
        style={{
          ...props.style,
          ...(backgroundColor ? { backgroundColor } : {})
        }}
      >
        {value}
      </td>
    );
  };

  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div style={{ padding: '20px' }}>
        Waiting for data or data is empty...
      </div>
    );
  }
  return (
    <div style={{ height: '100%', width: '100%' }}>
      <GridHelper
        toolbarSettings={{
          filterHighlights: true,
          expandCollapseAllButton: true,
          pdfExportButton: true,
          excelExportButton: true,
          externalFilter: true,
          showFeaturesConfigurator: true,
          showColumnsConfigurator: true,
          showGroupingConfigurator: true
        }}
        states={{
          copyFormat,
          setCopyFormat,
          copyFormats,
          selectedCells,
          setSelectedCells,
          setFilter,
          selectedDataItems,
          schema
        }}
        data={data}
        initialDataState={{
          skip: page.skip,
          take: page.take
        }}
      >
        <Grid
          {...filter}
          selectable={selectableSettings}
          onSelectionChange={onSelectionChange}
          onPageChange={onPageChange}
          expandField="expanded"
          style={{
            height: '520px'
          }}
          reorderable={true}
          resizable={true}
        >
          {data.length > 0 &&
            columns.map(key => {
              const sampleValue = data[0][key];
              const type = detectColumnType(sampleValue, schema[key]);
              let columnProps: any = {
                key,
                field: key,
                title: key
              };

              if (
                sampleValue === null ||
                (typeof sampleValue === 'number' &&
                  Number.isNaN(sampleValue))
              ) {
                columnProps.cells = { data: CustomCell };
              } else if (type === 'date') {
                columnProps.filter = 'date';
                columnProps.format = '{0:D}';
              } else if (type === 'numeric') {
                columnProps.filter = 'numeric';
              } else if (type === 'boolean') {
                columnProps.filter = 'boolean';
              } else if (type === 'json') {
                columnProps.filter = 'text';
                columnProps.filterable = false; // optional: cannot filter nested objects easily
                columnProps.groupable = false;
                columnProps.cells = { data: TruncatedCell };
              }

              if (!columnProps.cells) {
                columnProps.cells = { data: NormalCustomCell };
              }
              return <Column {...columnProps} />;
            })}
        </Grid>
      </GridHelper>
    </div>
  );
};

export default KendoGridWidget;
