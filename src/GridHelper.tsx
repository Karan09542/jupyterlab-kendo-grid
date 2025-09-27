import * as React from 'react';
import { Button } from '@progress/kendo-react-buttons';
import { Slide } from '@progress/kendo-react-animation';
import {
  fileExcelIcon,
  filePdfIcon,
  chevronDoubleDownIcon,
  chevronDoubleRightIcon,
  gearIcon,
  columnsIcon,
  graphIcon
} from '@progress/kendo-svg-icons';
import { Checkbox, Input } from '@progress/kendo-react-inputs';
import { Popup } from '@progress/kendo-react-popup';
import { GridPDFExport } from '@progress/kendo-react-pdf';
import {
  ExcelExport,
  ExcelExportColumn
} from '@progress/kendo-react-excel-export';
import {
  Grid,
  GridColumn as Column,
  GridToolbar,
  GridProps,
  GridExpandChangeEvent,
  GridHeaderSelectionChangeEvent,
  GridCustomCellProps,
  GridDataStateChangeEvent,
  GridHandle,
} from '@progress/kendo-react-grid';

import {
  process,
  GroupResult,
  State,
} from '@progress/kendo-data-query';
import { getNestedValue, SVGIcon } from '@progress/kendo-react-common';
import {
  Notification,
  NotificationGroup
} from '@progress/kendo-react-notification';
import { renderCellValue } from './util/kendoUtil';
import { createPortal } from 'react-dom';
import { DropDownList } from '@progress/kendo-react-dropdowns';
import { ChartWizard } from './components/ChartWizard';

type SelectDescriptor = Record<string, boolean>;

const getHighlight = (value: string, filter: string) => {
  let index = value.toLocaleLowerCase().indexOf(filter.toLocaleLowerCase());
  if (index >= 0) {
    let left = value.substr(0, index);
    let right = value.substring(index + filter.length, value.length);
    return (
      <React.Fragment>
        {left}
        <span style={{ backgroundColor: '#a8edb3' }}>
          {value.substr(index, filter.length)}
        </span>
        {getHighlight(right, filter)}
      </React.Fragment>
    );
  }
  return value;
};

function highlightSearchTextInReactChildren(
  children: React.ReactNode,
  searchText: string
): React.ReactNode {
  function highlightInNode(node: React.ReactNode): React.ReactNode {
    if (typeof node === 'string') {
      const modifiedContent = node.replace(
        new RegExp(`(${searchText})`, 'gi'),
        '<span style="background-color:#a8edb3">$1</span>'
      );
      if (node !== modifiedContent) {
        return <span dangerouslySetInnerHTML={{ __html: modifiedContent }} />;
      }
    } else if (React.isValidElement(node)) {
      if (!node.props.children.map) {
        return React.cloneElement(
          node,
          {},
          highlightInNode(node.props.children)
        );
      } else {
        return React.cloneElement(
          node,
          {},
          node.props.children?.map((ch: React.ReactNode) => highlightInNode(ch))
        );
      }
    }

    return node;
  }
  return React.Children.map(children, (child: React.ReactNode) => {
    return highlightInNode(child);
  });
}

const getNumberOfItems = (
  data: any[],
  select: Record<string, boolean>
): number => {
  let count = 0;
  data.forEach(item => {
    if (item.items) {
      count = count + getNumberOfItems(item.items, select);
    } else {
      count++;
    }
  });
  return count;
};

const generateGroupIds = (data: any[], parentId = '') => {
  data.forEach((item, index) => {
    if (item.aggregates) {
      const id = parentId ? `${parentId}_${index}` : `${index}`;
      item.groupId = id;

      if (Array.isArray(item.items)) {
        generateGroupIds(item.items, id);
      }
    }
  });
};

const getDataColumnsTitles = (gridChildren: any[]): Record<string, boolean> => {
  let columns: Record<string, boolean> = {};
  gridChildren.forEach(child => {
    if (
      child.type.displayName === 'KendoReactGridColumn' &&
      child.props.field &&
      child.props.field !== 'selected'
    ) {
      columns[child.props.title ?? child.props.field] = true;
    }
  });
  return columns;
};

const getGridFieldColumns = (gridChildren: any[]): Array<any> => {
  let fieldColumns: Array<any> = [];
  gridChildren.map((child: any) => {
    if (
      child.type.displayName === 'KendoReactGridColumn' &&
      child.props &&
      child.props.field &&
      child.props.field !== 'selected'
    ) {
      fieldColumns.push(child.props);
    }
  });
  return fieldColumns;
};

const TOOLBAR_BUTTON_TYPE = 'primary';

export const GridHelper: React.FC<any> = props => {
  const {
    externalFilter,
    expandCollapseAllButton,
    excelExportButton,
    pdfExportButton,
    showColumnsConfigurator,
    showFeaturesConfigurator,
    filterHighlights
  } = props.toolbarSettings ?? {};
  const GridProps = props.children.props;
  const [filterValue, setFilterValue] = React.useState<string | null>(null);

  // Needed for toggling features from the configurator
  const [defaultConfiguration, setDefaultConfiguration] = React.useState({
    filterable: props.filterable ?? GridProps.filterable,
    selectable: props.selectable ?? GridProps.selectable,
    sortable: props.sortable ? props.sortable : GridProps.sortable,
    groupable: props.groupable ?? GridProps.groupable,
    pageable: props.pageable ?? GridProps.pageable,
    navigatable: props.navigatable ?? GridProps.navigatable,
    addHeaderInSelection: true
  });

  type States = {
    copyFormat: string;
    setCopyFormat: (copyFormat: string) => void;
    copyFormats: string[];
    selectedCells: Map<string, boolean>;
    setSelectedCells: React.Dispatch<
      React.SetStateAction<Map<string, boolean>>
    >;
    setFilter: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    selectedDataItems: any[];
    schema: Record<string, string>;
  };

  const {
    copyFormat,
    setCopyFormat,
    copyFormats,
    selectedCells,
    setSelectedCells,

    setFilter,
    selectedDataItems,
    schema
  } = props.states as States;

  const [configuration, setConfiguration] = React.useState({
    ...defaultConfiguration
  });

  React.useEffect(() => {
    setConfiguration({
      ...configuration,
      pageable: props.pageable ?? GridProps.pageable
    });
  }, [props.pageable, GridProps.pageable]);

  React.useEffect(() => {
    setConfiguration({
      ...configuration,
      filterable: props.filterable ?? GridProps.filterable
    });
  }, [props.filterable, GridProps.filterable]);

  React.useEffect(() => {
    setConfiguration({
      ...configuration,
      groupable: props.groupable ?? GridProps.groupable
    });
  }, [props.groupable, GridProps.groupable]);

  React.useEffect(() => {
    setConfiguration({
      ...configuration,
      selectable: props.selectable ?? GridProps.selectable
    });
  }, [props.selectable, GridProps.selectable]);

  const masterRef = React.useRef<any[] | null>(null);
  function getInitialData() {
    const initialData = props.data ?? GridProps.data ?? [];
    return initialData;
  }

  // This effect runs whenever the parent component passes new data down.
  React.useEffect(() => {
    // We add an 'id' if it's missing, which can be helpful.
    // And ensure we have a fresh copy of the array.
    // const initialData = getInitialData();
    masterRef.current = getInitialData();
    setOriginalData(masterRef.current as any[]);
  }, [props.data, GridProps.data]); // Dependency array

  // 1. The original, unmodified data from the props. This is our single source of truth.
  const [originalData, setOriginalData] = React.useState<any[]>([]);

  const [dataState, setDataState] = React.useState<State>(
    props.initialDataState ?? { skip: null }
  );
  const [showChart, setShowChart] = React.useState(false);

  React.useEffect(() => {
    if (configuration.pageable) {
      setDataState(prev => ({ ...prev, ...props.initialDataState }));
    } else {
      setDataState(prev => ({ ...prev, skip: 0, take: undefined }));
      setFilter(prev => ({ ...prev, pageable: false }));
    }
  }, [props.initialDataState.skip, configuration.pageable]);

  const [exportColumns, setExportColumns] = React.useState<Array<any>>(
    getGridFieldColumns(GridProps.children)
  );

  const [columnsState, setColumnsState] = React.useState(
    getDataColumnsTitles(GridProps.children)
  );
  const [select, setSelect] = React.useState<SelectDescriptor>({});
  const [expandedGroupIds, setExpandedGroupIds] = React.useState<string[]>([]);
  const [allGroupIds, setAllGroupIds] = React.useState<string[]>([]);

  const [collapse, setCollapse] = React.useState(false);
  // false = currently expanded, true = currently collapsed

  const handleExpandCollapseAll = () => {
    if (collapse) {
      // Expand all
      setExpandedGroupIds(allGroupIds);
      setCollapse(false);
    } else {
      // Collapse all
      setExpandedGroupIds([]);
      setCollapse(true);
    }
  };

  const [total, setTotal] = React.useState(originalData.length);

  // Updates the configuration settings
  const updateConfiguration = (
    setting: keyof typeof defaultConfiguration,
    state: boolean
  ) => {
    let defaultValue = defaultConfiguration[setting];
    let newSettings = {
      ...configuration
    };
    // if the property state is "true", use the defaultValue (if it was set initially). This handles the case
    // where "pageable" and "sortable" settings are initially objects

    newSettings[setting] = state ? (defaultValue ? defaultValue : true) : false;
    if (setting === 'pageable') {
      setDataState({ ...dataState, take: state ? 10 : undefined });
    } else if (setting === 'groupable' && !state) {
      setDataState({ ...dataState, group: undefined });
    } else if (setting === 'filterable' && !state) {
      setDataState({ ...dataState, filter: undefined });
    }
    setFilter(prev => ({ ...prev, [setting]: state }));
    setConfiguration(newSettings);
    // setSelectedCells(new Map<string, boolean>());
  };

  // Updates the columns visibility state
  const updateColumns = (setting: string, state: boolean) => {
    setColumnsState(prev => ({
      ...prev,
      [setting]: state
    }));
  };

  const generateGroupIds = (data: any[], parentId = '') => {
    data.forEach((item, index) => {
      if (item.aggregates) {
        // This identifies a group row
        const id = parentId ? `${parentId}_${index}` : `${index}`;
        item.groupId = id;

        if (Array.isArray(item.items)) {
          generateGroupIds(item.items, id);
        }
      }
    });
  };

  function buildDisplayData(
    originalData: any[],
    headCount = 10,
    tailCount = 10
  ) {
    const total = originalData.length;

    // अगर data छोटा है तो direct return कर दो
    if (total <= headCount + tailCount) {
      return originalData;
    }

    const head = originalData.slice(0, headCount);
    const tail = originalData.slice(total - tailCount, total);

    // placeholder row बनाएँ
    const placeholderRow = Object.fromEntries(
      Object.keys(originalData[0]).map(k => [k, '...'])
    );

    return [...head, placeholderRow, ...tail];
  }

  const finalData = React.useMemo(() => {
    // 1. Get the fully processed data from Kendo
    const processed = process(originalData, dataState);
    processed.data = buildDisplayData(processed.data);

    // 2. If not grouping, we're done. Return the data.
    if (!dataState.group || dataState.group.length === 0) {
      setTotal(processed.total ?? 0);
      return processed;
    }

    // 3. Helper function to walk the data tree and "slice" out items from collapsed groups
    const sliceCollapsedGroups = (groups: any[]): any[] => {
      return groups.map(group => {
        const isExpanded = expandedGroupIds.includes(group.groupId as string);

        // Create a new group object with an 'expanded' flag for the Grid
        const newGroup: GroupResult & { expanded?: boolean } = {
          ...group,
          expanded: isExpanded,
          // The "slice": If collapsed, replace items with an empty array
          items: isExpanded ? group.items : []
        };

        // If the group is expanded and its children are also groups (nested grouping), recurse
        if (
          isExpanded &&
          newGroup.items[0] &&
          (newGroup.items[0] as GroupResult).aggregates !== undefined
        ) {
          newGroup.items = sliceCollapsedGroups(
            newGroup.items as GroupResult[]
          );
        }

        return newGroup;
      });
    };

    // 4. Generate unique IDs for all groups first
    generateGroupIds((processed as any).data);

    // 5. Apply our slicing logic
    (processed as any).data = sliceCollapsedGroups((processed as any).data);

    setTotal(processed.total ?? 0);
    return processed;
  }, [originalData, dataState, expandedGroupIds]);

  // // 🔹Grid Event

  const collectAllGroupIds = (groups: any[], ids: string[] = []): string[] => {
    groups.forEach(group => {
      if (group.groupId) {
        ids.push(group.groupId);
        if (group.items && group.items[0]?.aggregates) {
          collectAllGroupIds(group.items, ids);
        }
      }
    });
    return ids;
  };
  const onDataStateChange = (event: GridDataStateChangeEvent) => {
    const newGroupState = event.dataState.group;
    const oldGroupState = dataState.group;
    setCollapse(false);

    // Check if the grouping definition has changed.
    if (JSON.stringify(newGroupState) !== JSON.stringify(oldGroupState)) {
      // If there are new groups, we need to calculate the new expanded IDs.
      if (newGroupState && newGroupState.length > 0) {
        // 1. Process the data with the NEW state to get the full group structure.
        const processed = process(originalData, event.dataState);

        // 2. Assign unique IDs to all groups and sub-groups.
        generateGroupIds(processed.data as any[]);

        // 3. Recursively collect ALL group IDs.
        // const allGroupIds: string[] = [];

        const ids = collectAllGroupIds(processed.data as any[]);
        // 4. Update BOTH states at the same time!
        setDataState(event.dataState);
        setExpandedGroupIds(ids);
        setAllGroupIds(ids);
      } else {
        // If groups were removed, clear the expanded IDs and update the state.
        setDataState(event.dataState);
        setExpandedGroupIds([]);
        setAllGroupIds([]);
      }
    } else {
      // If only sorting, filtering, or paging changed, just update the dataState.
      setDataState(event.dataState);
    }
  };

  const gridRef = React.useRef<GridHandle>(null);
  type NotificationStateValue = {
    state: boolean;
    message: string;
  };
  interface NotificationState {
    success: NotificationStateValue;
    warning: NotificationStateValue;
    error: NotificationStateValue;
    info: NotificationStateValue;
    none: NotificationStateValue;
  }
  const [notificationState, setNotificationState] =
    React.useState<NotificationState>({
      success: { state: false, message: '' },
      error: { state: false, message: '' },
      warning: { state: false, message: '' },
      info: { state: false, message: '' },
      none: { state: false, message: '' }
    });
  const onToggle = (
    flag: keyof NotificationState,
    message: string,
    timeout: number = 2000
  ) => {
    setNotificationState(prev => ({
      ...prev,
      [flag]: { ...prev[flag], state: !prev[flag].state, message }
    }));

    setTimeout(() => {
      setNotificationState(prev => ({
        ...prev,
        [flag]: { ...prev[flag], state: false, message: '' }
      }));
    }, timeout);
  };

  const notificationPosition = {
    topLeft: { top: 3, left: 3, alignItems: 'flex-start' },
    topCenter: { top: 3, left: '50%', transform: 'translateX(-50%)' },
    topRight: { top: 3, right: 3 },
    bottomLeft: { bottom: 3, left: 3, alignItems: 'flex-start' },
    bottomCenter: { bottom: 3, left: '50%', transform: 'translateX(-50%)' },
    bottomRight: { bottom: 3, right: 3, alignItems: 'flex-end' }
  };
  const getSelectedDataAsArray = (
    selection: {
      startRowIndex: number;
      endRowIndex: number;
      startColIndex: number;
      endColIndex: number;
    },
    columns: any[],
    originalData: any[]
  ): string[][] => {
    // const { startRowIndex, endRowIndex, startColIndex, endColIndex } =
    //   selection;
    // const selectedColumns = columns.slice(startColIndex, endColIndex + 1);

    // // Header row
    // const header = selectedColumns.map(col => col.title || col.field || '');

    // const dataRows = [];
    // for (let i = startRowIndex; i <= endRowIndex; i++) {
    //   const dataItem = originalData[i];
    //   if (!dataItem) continue;

    //   const row = selectedColumns.map(col => {
    //     const value = getNestedValue(col.field, dataItem);
    //     return renderCellValue(value);
    //   });
    //   dataRows.push(row);
    // }

    const { startRowIndex, endRowIndex, startColIndex, endColIndex } =
      selection;

    // We only care about the columns that are actually part of the selection rectangle
    const selectedColumns = columns.slice(startColIndex, endColIndex + 1);

    // Header row
    const header = selectedColumns.map(col => col.title || col.field || '');

    const dataRows = [];
    // Iterate through the rows within the selection rectangle
    for (let i = startRowIndex; i <= endRowIndex; i++) {
      const dataItem = originalData[i];
      if (!dataItem) continue;

      // Build the row, but only include cells that are actually selected for non-rectangular selections
      const row = selectedColumns.map((col, idx) => {
        const currentColIndex = startColIndex + idx;
        const cellKey = `${i}:${currentColIndex}`;

        // If the cell is in our selection map, get its value. Otherwise, it's an empty string.
        if (selectedCells.has(cellKey)) {
          const value = getNestedValue(col.field, dataItem);
          return renderCellValue(value);
        }
        return '';
      });
      dataRows.push(row);
    }

    if (configuration.addHeaderInSelection) {
      return [header, ...dataRows];
    } else {
      return dataRows;
    }
  };

  const formatAsDelimited = (
    dataArray: string[][],
    delimiter: string
  ): string => {
    const escapeCell = (cell: string): string => {
      // If the cell contains a double quote, the delimiter, or a newline,
      // it needs to be quoted.
      if (
        cell.includes('"') ||
        cell.includes(delimiter) ||
        cell.includes('\n')
      ) {
        // Escape internal double quotes by doubling them and wrap the whole thing in quotes.
        // return `"${cell.replace(/"/g, '""')}"`;
      }
      // Otherwise, return the cell as is.
      return cell;
    };

    return dataArray.map(row => row.map(escapeCell).join(delimiter)).join('\n');
  };
  // Formatter for a "pretty" text table with padding
  const formatAsTextTable = (dataArray: string[][]): string => {
    if (dataArray.length === 0) return '';

    // 1. Measure max width for each column (same as before)
    const columnWidths = dataArray[0].map((_, colIndex) => {
      let maxWidth = 0;
      for (let rowIndex = 0; rowIndex < dataArray.length; rowIndex++) {
        const cellLength = dataArray[rowIndex][colIndex].length;
        if (cellLength > maxWidth) {
          maxWidth = cellLength;
        }
      }
      return maxWidth;
    });

    // 2. Create the border line string (e.g., "+------+------------+")
    const borderLine = `+${columnWidths
      .map(w => '-'.repeat(w + 2))
      .join('+')}+`;

    // 3. Create the header row
    const headerRow = `| ${dataArray[0]
      .map((cell, colIndex) => cell.padEnd(columnWidths[colIndex], ' '))
      .join(' | ')} |`;

    // 4. Create the data rows
    const dataRows = dataArray
      .slice(1)
      .map(row => {
        return `| ${row
          .map((cell, colIndex) => cell.padEnd(columnWidths[colIndex], ' '))
          .join(' | ')} |`;
      })
      .join('\n');

    // 5. Assemble the final table string
    return [borderLine, headerRow, borderLine, dataRows, borderLine].join('\n');
  };

  // Formatter for Markdown tables
  const formatAsMarkdown = (dataArray: string[][]): string => {
    if (dataArray.length === 0) return '';

    const header = dataArray[0];
    const dataRows = dataArray.slice(1);

    // Create the header and separator lines
    const headerLine = `| ${header.join(' | ')} |`;
    const separatorLine = `| ${header
      .map(h => '-'.repeat(h.length))
      .join(' | ')} |`;

    // Create the data rows
    const bodyLines = dataRows.map(row => `| ${row.join(' | ')} |`).join('\n');

    return [headerLine, separatorLine, bodyLines].join('\n');
  };

  const handleCopy = (event: React.ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (selectedCells.size === 0 || !gridRef.current) {
      return;
    }

    const rowIndexes: number[] = [];
    const colIndexes: number[] = [];

    // Get all selected row and column indexes from the map's keys
    selectedCells.forEach((value, key) => {
      const [row, col] = key.split(':').map(Number);
      rowIndexes.push(row);
      colIndexes.push(col);
    });

    // Find the min/max to create the rectangular bounding box
    const selectionRange = {
      startRowIndex: Math.min(...rowIndexes),
      endRowIndex: Math.max(...rowIndexes),
      startColIndex: Math.min(...colIndexes),
      endColIndex: Math.max(...colIndexes)
    };

    // 1. Get the selected data in a standardized 2D array format
    const dataArray = getSelectedDataAsArray(
      selectionRange,
      gridRef.current.columns,
      selectedDataItems
    );

    let textToCopy = '';

    // 2. Call the correct formatter based on the state
    switch (copyFormat) {
      case 'csv':
        textToCopy = formatAsDelimited(dataArray, ',');
        break;
      case 'markdown':
        textToCopy = formatAsMarkdown(dataArray);
        break;
      case 'text-table':
        textToCopy = formatAsTextTable(dataArray);
        break;
      case 'tab':
      default:
        textToCopy = formatAsDelimited(dataArray, '\t');
        break;
    }

    // 3. Write to clipboard
    event.clipboardData.setData('text/plain', textToCopy);
    onToggle('success', `Copied data as ${copyFormat.toUpperCase()}`);
  };
  const onHeaderSelectionChange = React.useCallback(
    (event: GridHeaderSelectionChangeEvent) => {
      const checked = (event.syntheticEvent.target as HTMLInputElement).checked;
      // setSelect(event.select);
      setSelect({ ...select, enabled: checked });
    },
    [select]
  );

  const onExpandChange = (event: GridExpandChangeEvent) => {
    const group = event.dataItem as any;
    if (event.value) {
      // Add the group's ID to our state array
      setExpandedGroupIds(prevIds => [...prevIds, group.groupId]);
    } else {
      // Remove the group's ID from our state array
      setExpandedGroupIds(prevIds =>
        prevIds.filter(id => id !== group.groupId)
      );
    }
  };

  const headerSelectionValue = React.useCallback(() => {
    const selectedItems = Object.values(select).filter(Boolean).length;

    return (
      selectedItems > 0 &&
      finalData.data.length > 0 &&
      selectedItems === getNumberOfItems(finalData.data, select)
    );
  }, [select, finalData.data]);

  // Type guard for components with displayName
  function hasDisplayName(
    type: string | React.JSXElementConstructor<any>
  ): type is React.JSXElementConstructor<any> & { displayName?: string } {
    return typeof type !== 'string' && 'displayName' in type;
  }

  const normalizeForSearch = (v: any) => {
    if (v === null || typeof v === 'undefined') return '';
    if (Array.isArray(v)) return v.join(' ');
    return String(v).toLocaleLowerCase();
  };

  const visibleColumnsFields = React.useMemo(() => {
    const map: Record<string, boolean> = {};
    React.Children.forEach(GridProps.children, (child: any) => {
      if (!child) return;

      // support both displayName and .name
      const typeName = child.type?.displayName ?? child.type?.name ?? '';
      if (typeName === 'KendoReactGridColumn') {
        const key = child.props.title ?? child.props.field;
        if ((columnsState as any)[key]) {
          map[child.props.field] = true;
        }
      }
    });
    return map;
  }, [GridProps.children, columnsState]);
  const runFilter = (value: string) => {
    // if empty — restore master
    if (!value || value.trim() === '') {
      setOriginalData(masterRef.current as any[]);
      return;
    }

    const q = value.toLocaleLowerCase().trim();

    // Always filter from masterRef.current (the true original data)
    const src = masterRef.current as any[];

    const filtered = src.filter((item: any) => {
      for (const property in visibleColumnsFields) {
        if (!visibleColumnsFields[property]) continue;

        // safe read (supports nested "a.b" fields)
        const cellValue = getNestedValue(property, item);

        if (cellValue === null || typeof cellValue === 'undefined') continue;

        const cellStr = normalizeForSearch(cellValue);
        if (cellStr.includes(q)) return true;
      }
      return false;
    });

    setOriginalData(filtered);
  };

  const onExternalFilterChange = (ev: any) => {
    const value = ev.target.value;
    setFilterValue(value);

    // If the filter is empty, show all the original data
    // if (!value) {
    //   const initialData = getInitialData();
    //   setOriginalData(initialData);
    //   return;
    // }

    // const visibleColumnsFields: Record<string, boolean> = {};
    // React.Children.forEach(GridProps.children, (child: any) => {
    //   if (
    //     child &&
    //     child.type.displayName === 'KendoReactGridColumn' &&
    //     (columnsState as any)[child.props.title ?? child.props.field]
    //   ) {
    //     visibleColumnsFields[child.props.field] = true;
    //   }
    // });

    // const newData = originalData.filter((item: any) => {
    //   // Search through all visible columns for a match
    //   for (const property in visibleColumnsFields) {
    //     if (visibleColumnsFields[property]) {
    //       // --- THIS IS THE FIX ---
    //       // 1. Safely get the value from the data item
    //       const cellValue = getNestedValue(property, item);

    //       // 2. If the value is null or undefined, it can't match, so skip it
    //       if (cellValue === null || typeof cellValue === 'undefined') {
    //         continue; // Go to the next property
    //       }

    //       // 3. Now it's safe to convert to a string and check for a match
    //       const cellValueString = String(cellValue).toLocaleLowerCase();
    //       if (cellValueString.includes(value.toLocaleLowerCase())) {
    //         return true; // Found a match, include this row in the results
    //       }
    //     }
    //   }
    //   return false; // No match found in any column for this row
    // });

    // setOriginalData(newData);
    runFilter(value);
  };

  const FilterHighlightCell = React.useCallback(
    (props: GridCustomCellProps) => {
      console.log('props: ', props);
      if (props.rowType === 'data') {
        const value =
          getNestedValue(props.field!, props.dataItem)?.toString() ?? '';
        if (!value) {
          return <td {...props.tdProps}>{props.children}</td>;
        }
        if (
          filterValue &&
          filterValue.length > 0 &&
          value.toLocaleLowerCase().indexOf(filterValue.toLocaleLowerCase()) >=
            0
        ) {
          const children = highlightSearchTextInReactChildren(
            props.children,
            filterValue
          );
          return <td {...props.tdProps}>{children}</td>;
        }
      }

      return <td {...props.tdProps}>{props.children}</td>;
    },
    [filterValue]
  );

  const _pdfExport = React.useRef<GridPDFExport | null>(null);
  const _excelExport = React.useRef<ExcelExport | null>(null);

  const exportToPdf = () => {
    if (_pdfExport.current) {
      _pdfExport.current.save();
    }
  };
  const exportToExcel = () => {
    if (_excelExport.current) {
      _excelExport.current.save(finalData.data);
    }
  };

  const HighlightWrapperCell = (
    OriginalCellComponent: React.ComponentType<GridCustomCellProps>,
  ) => {
    // It returns a NEW component
    return (props: GridCustomCellProps) => {
      // Get the filterValue from the GridHelper's scope (we'll pass it in)

      const value =
        getNestedValue(props.field!, props.dataItem)?.toString() ?? '';

      // Check if highlighting is needed
      const shouldHighlight =
        filterValue &&
        filterValue.length > 0 &&
        value.toLocaleLowerCase().includes(filterValue.toLocaleLowerCase());

      if (shouldHighlight) {
        // If we need to highlight, do the highlighting logic
        const highlightedContent = getHighlight(value, filterValue);
        return <td {...props.tdProps}>{highlightedContent}</td>; // Assuming tdProps exists, adjust if not
      } else {
        // If no highlighting is needed, render the ORIGINAL cell component
        return <OriginalCellComponent {...props} />;
      }
    };
  };

  const gridChildren = React.useMemo(() => {
    // Normalize children so we can safely map/filter
    const allChildren = React.Children.toArray(
      GridProps.children
    ) as React.ReactElement[];

    const toolBar = allChildren.find(c => {
      const el = c as React.ReactElement;
      return (
        hasDisplayName(el.type) &&
        el.type.displayName === 'KendoReactGridToolbar'
      );
    }) as React.ReactElement | undefined;

    const gridToolbarRef = React.createRef<HTMLDivElement>();
    const gridToolBar = (
      <GridToolbar ref={gridToolbarRef} {...toolBar?.props}>
        {expandCollapseAllButton && configuration.groupable && (
          <div>
            <ExpandCollapseButton
              onClick={handleExpandCollapseAll}
              collapse={collapse}
            />
          </div>
        )}

        {externalFilter && (
          <div>
            <ExternalFilter
              filterValue={filterValue}
              onChange={onExternalFilterChange}
              setCopyFormat={setCopyFormat}
              copyFormats={copyFormats}
            />
          </div>
        )}

        {/* showing row x columns */}
        {originalData.length > 0 && (
          <div>{`${originalData.length} rows × ${
            Object.keys(originalData[0]).length
          } columns`}</div>
        )}

        {toolBar && toolBar.props.children && (
          <div>{toolBar.props.children}</div>
        )}

        <div
          style={{
            right: '15px',
            float: 'right',
            position: 'absolute',
            display: 'flex',
            gap: '8px'
          }}
        >
          <Button
            type="button"
            icon="ea00"
            svgIcon={graphIcon}
            themeColor={TOOLBAR_BUTTON_TYPE}
            size="small"
            onClick={() => setShowChart(true)}
          ></Button>
          <div>
            {excelExportButton && (
              <Button
                onClick={exportToExcel}
                themeColor={TOOLBAR_BUTTON_TYPE}
                size="small"
                title={'Export to Excel'}
                svgIcon={fileExcelIcon}
              />
            )}
          </div>
          <div>
            {pdfExportButton && (
              <Button
                onClick={exportToPdf}
                themeColor={TOOLBAR_BUTTON_TYPE}
                size="small"
                title={'Export to PDF'}
                svgIcon={filePdfIcon}
              />
            )}
          </div>
          <div>
            {showColumnsConfigurator && (
              <ColumnsButton onChange={updateColumns} options={columnsState} />
            )}
          </div>

          <div>
            {showFeaturesConfigurator && (
              <ConfiguratorButton
                onChange={updateConfiguration}
                options={configuration}
              />
            )}
          </div>
        </div>
      </GridToolbar>
    );

    let children = allChildren.map((child, index) => {
      if (
        hasDisplayName(child.type) &&
        child.type.displayName === 'KendoReactGridColumn'
      ) {
        if (child.props.columnType === 'checkbox') {
          return (
            <Column
              key={index}
              {...child.props}
              headerSelectionValue={headerSelectionValue()}
            />
          );
        } else if (columnsState[child.props.title ?? child.props.field]) {
          return <Column {...child.props} key={index} />;
        } else if (!child.props.field) {
          return <Column {...child.props} key={index} />;
        }
      } else if (
        hasDisplayName(child.type) &&
        child.type.displayName === 'KendoReactGridToolbar'
      ) {
        return null;
      } else {
        return child;
      }
    });

    if (props.toolbarSettings) {
      children.push(gridToolBar);
    } else if (toolBar) {
      children.push(toolBar);
    }

    return children;

    // let children = allChildren
    //   .map((child: any, index) => {
    //     // Check if this child is a visible data column
    //     const isVisibleColumn =
    //       hasDisplayName(child.type) &&
    //       child.type.displayName === 'KendoReactGridColumn' &&
    //       columnsState[child.props.title ?? child.props.field];

    //     if (isVisibleColumn) {
    //       // Get the original cell renderer defined in KendoGridWidget.tsx
    //       // It could be TruncatedCell, CustomCell, or NormalCustomCell
    //       const OriginalCellComponent =
    //         child.props.cells?.data; // Fallback to a default

    //       // Create our wrapped component that adds highlighting
    //       const WrappedCell = HighlightWrapperCell(OriginalCellComponent);

    //       // Clone the original column, but override its cell renderer with our new wrapped one
    //       return React.cloneElement(child, {
    //         key: index,
    //         cells: {
    //           ...child.props.cells,
    //           data: (cellProps: GridCustomCellProps) => (
    //             <WrappedCell
    //               {...cellProps}
    //               // Pass the state from GridHelper down to the wrapper
    //               // filterValue={filterValue}
    //             />
    //           )
    //         }
    //       });
    //     }

    //     // Handle checkbox columns and other special cases as before
    //     if (
    //       hasDisplayName(child.type) &&
    //       child.type.displayName === 'KendoReactGridColumn' &&
    //       child.props.columnType === 'checkbox'
    //     ) {
    //       return (
    //         <Column
    //           key={index}
    //           {...child.props}
    //           headerSelectionValue={headerSelectionValue()}
    //         />
    //       );
    //     }

    //     // Hide the original toolbar, as we will add our enhanced one later
    //     if (
    //       hasDisplayName(child.type) &&
    //       child.type.displayName === 'KendoReactGridToolbar'
    //     ) {
    //       return null;
    //     }

    //     // Return other non-column children
    //     return child;
    //   })
    //   .filter(Boolean); // Filter out any nulls from hidden columns

    // // Your logic to add the toolbar back remains the same
    // if (props.toolbarSettings) {
    //   children.push(gridToolBar);
    // } else if (toolBar) {
    //   children.push(toolBar);
    // }

    // return children;
  
  
  }, [
    GridProps.children,
    columnsState,
    configuration,
    dataState,
    filterValue,
    headerSelectionValue
    // hasCollapsed
  ]);

  const newProps: GridProps = {
    ...props.children.props,
    ref: gridRef,
    // onHeaderSelectionChange: onHeaderSelectionChange,
    children: null,
    data: finalData,
    onDataStateChange: onDataStateChange,
    ...dataState,
    total: total,
    select
    // selectedField: "number",
    // DataItemKey: DATA_ITEM_KEY,
    // clipboard: {
    //   copyHeaders: true
    // }
  };

  const renderedGridProps = {
    // ... your other props
    ...newProps,
    ...configuration,
    ...dataState,
    // expandField: 'expanded', // Tells the Grid to show expand/collapse arrows
    onExpandChange: onExpandChange,
    children: gridChildren
  };

  // if (filterHighlights) {
  //   if (!renderedGridProps.cells) {
  //     renderedGridProps.cells = {};
  //   }
  //   console.log('renderedGridProps.cells: ', renderedGridProps.cells);
  //   renderedGridProps.cells.data = FilterHighlightCell;
  // }

  const GridComponent = <Grid {...renderedGridProps} />;

  const ExcelExportCell = (props: any) => {
    const value = getNestedValue(props.field, props.dataItem);
    const displayValue = renderCellValue(value); // Use your existing formatting logic
    return <td>{displayValue}</td>;
  };

  const notificationRoot = document.querySelector('.jp-WindowedPanel-outer');

  return (
    <div onCopy={handleCopy}>
      <React.Fragment>
        <GridPDFExport ref={_pdfExport} margin="1cm">
          {GridComponent}
        </GridPDFExport>
        <ExcelExport
          data={finalData.data} // IMPORTANT: Pass the actual array of data
          group={dataState.group}
          fileName="ExportedData.xlsx" // Give the file a name
          ref={_excelExport}
        >
          {/*
          Dynamically create ExcelExportColumn components for each visible column.
          This tells the exporter what to include.
        */}
          {exportColumns
            .filter((col: any) => (columnsState as any)[col.title ?? col.field])
            .map((col: any, idx: number) => (
              <ExcelExportColumn
                key={`idx-${idx}`}
                field={col.field}
                title={col.title}
                width={col.width}
              />
            ))}
        </ExcelExport>
        {GridComponent}
        {createPortal(
          <NotificationGroup
            style={{
              ...notificationPosition.topRight,
              position: 'fixed'
            }}
          >
            <Slide direction={'left'}>
              {notificationState.success.state && (
                <Notification
                  type={{ style: 'success', icon: false }}
                  onClose={() =>
                    setNotificationState(prev => ({
                      ...prev,
                      success: { ...prev.success, state: false, message: '' }
                    }))
                  }
                >
                  {notificationState.success.message}
                </Notification>
              )}
            </Slide>
          </NotificationGroup>,
          notificationRoot as HTMLElement
        )}
        {showChart && (
          <ChartWizard
            data={finalData.data}
            columns={Object.keys(finalData.data[0])}
            schema={schema}
            onClose={() => setShowChart(false)}
          />
        )}
      </React.Fragment>
    </div>
  );
};

// ---------- ExternalFilter ----------
interface ExternalFilterProps {
  filterValue: string | null;
  onChange: (e: any) => void;
  setCopyFormat: (format: string) => void;
  copyFormats: string[];
}
// ExternalFilter

const ExternalFilter: React.FC<ExternalFilterProps> = props => {
  return (
    <React.Fragment>
      <span style={{ padding: '5px' }}>Search: </span>
      <span>
        <Input
          value={props.filterValue ? props.filterValue : ''}
          onChange={props.onChange}
          style={{
            border: '2px solid #ccc',
            boxShadow: 'inset 0px 0px 0.5px 0px rgba(0,0,0,0.0.1)'
          }}
        />
      </span>
      <DropDownList
        style={{ margin: '0 5px' }}
        onChange={e => props.setCopyFormat(e.value)}
        data={props.copyFormats}
        defaultValue="tab"
      />
    </React.Fragment>
  );
};

// ---------- ExpandCollapseButton ----------
interface ExpandCollapseButtonProps {
  collapse: boolean;
  onClick: () => void;
}
// Expand/Collapse All Groups button
const ExpandCollapseButton: React.FC<ExpandCollapseButtonProps> = props => {
  return (
    <Button
      onClick={props.onClick}
      themeColor={TOOLBAR_BUTTON_TYPE}
      size="small"
      title={(props.collapse ? 'Expand' : 'Collapse') + ' all groups'}
      svgIcon={!props.collapse ? chevronDoubleDownIcon : chevronDoubleRightIcon}
    ></Button>
  );
};

// ---------- ColumnsButton ----------
interface ColumnsButtonProps {
  options: Record<string, boolean>;
  onChange: (setting: string, state: boolean) => void;
}
// Columns show/hide
const ColumnsButton: React.FC<ColumnsButtonProps> = props => {
  return (
    <ConfiguratorButtonBase<ConfigSetting>
      {...props}
      icon={columnsIcon}
      title="Show/Hide Columns"
    />
  );
};

// ---------- ConfiguratorButton ----------
type ConfigSetting =
  | 'filterable'
  | 'selectable'
  | 'sortable'
  | 'groupable'
  | 'pageable';

interface ConfiguratorButtonProps {
  options: Record<ConfigSetting, boolean>;
  onChange: (setting: ConfigSetting, state: boolean) => void;
}

// Settings button
const ConfiguratorButton: React.FC<ConfiguratorButtonProps> = props => {
  return (
    <ConfiguratorButtonBase<ConfigSetting>
      {...props}
      icon={gearIcon}
      title="Settings"
    />
  );
};

// Button showing popup with all properties of an object
// props.options is the object with the properties that will be rendered in the checkbox list
// props.icon is the name of the button icon
// props.title sets the title of the button
// props.onChange returns the toggled option/property

// ---------- ConfiguratorButtonBase ----------
interface ConfiguratorButtonBaseProps<T extends string = string> {
  onChange: (setting: T, state: boolean) => void;
  options: Record<T, boolean>;
  icon: SVGIcon;
  title: string;
}

const ConfiguratorButtonBase = <T extends string>(
  props: ConfiguratorButtonBaseProps<T>
) => {
  const anchor = React.useRef(null);
  const [show, setShow] = React.useState(false);
  const onClick = () => {
    setShow(!show);
  };

  const onChange = (ev: any) => {
    let setting = ev.target.element.attributes['data-attr'].value;
    props.onChange(setting, ev.value);
  };

  React.useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      let wrappingEl = document.querySelector('.configurator-wrap-element');
      if (wrappingEl && !wrappingEl.contains(event.target as Node)) {
        setShow(false);
      }
    };

    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, []);

  return (
    <React.Fragment>
      <span ref={anchor} title={props.title}>
        <Button
          onClick={onClick}
          themeColor={TOOLBAR_BUTTON_TYPE}
          svgIcon={props.icon}
          size="small"
        ></Button>
      </span>
      <Popup
        margin={{ vertical: 10, horizontal: 0 }}
        anchor={anchor.current}
        anchorAlign={{ vertical: 'bottom', horizontal: 'right' }}
        popupAlign={{ vertical: 'top', horizontal: 'right' }}
        show={show}
      >
        <div
          className="configurator-wrap-element"
          style={{
            padding: '10px',
            backgroundColor: '#fefefe',
            border: '1px solid #ddd'
          }}
        >
          <div style={{ paddingBottom: '5px' }}>{props.title}:</div>
          <div>
            {Object.keys(props.options).map((setting, index) => {
              const key = setting as T; // assert type
              let checked =
                props.options[key] != null && props.options[key] !== false;
              return (
                <div style={{ padding: '3px 5px 5px 0px' }} key={index}>
                  <div style={{ width: '20px', display: 'inline-block' }}>
                    <Checkbox
                      value={checked}
                      onChange={onChange}
                      data-attr={setting}
                    />
                  </div>{' '}
                  {setting.charAt(0).toUpperCase() + setting.slice(1)}
                </div>
              );
            })}
          </div>
        </div>
      </Popup>
    </React.Fragment>
  );
};
