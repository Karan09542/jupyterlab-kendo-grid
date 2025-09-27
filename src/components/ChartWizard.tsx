import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogActionsBar } from '@progress/kendo-react-dialogs';
import { Button, ButtonGroup } from '@progress/kendo-react-buttons';
import { DropDownList, MultiSelect } from '@progress/kendo-react-dropdowns';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  RadialLinearScale,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import {
  Bar,
  Line,
  Pie,
  Doughnut,
  Scatter,
  Bubble,
  PolarArea,
  Radar
} from 'react-chartjs-2';
import zoomPlugin from 'chartjs-plugin-zoom';
import {
  arrowRotateCcwIcon,
  xIcon,
  zoomInIcon,
  zoomOutIcon
} from '@progress/kendo-svg-icons';

// register chart components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  RadialLinearScale,
  Title,
  Tooltip,
  Legend,
  zoomPlugin
);

// color palettes (same as before)
const VIBRANT_COLORS = [
  'rgba(54, 162, 235, 0.7)',
  'rgba(255, 99, 132, 0.7)',
  'rgba(75, 192, 192, 0.7)',
  'rgba(255, 206, 86, 0.7)',
  'rgba(153, 102, 255, 0.7)',
  'rgba(255, 159, 64, 0.7)'
];
const VIBRANT_BORDERS = [
  'rgb(54, 162, 235)',
  'rgb(255, 99, 132)',
  'rgb(75, 192, 192)',
  'rgb(255, 206, 86)',
  'rgb(153, 102, 255)',
  'rgb(255, 159, 64)'
];

interface ChartWizardProps {
  data: any[];
  columns: string[];
  schema: Record<string, string>;
  onClose: () => void;
}

type SelectionShape = {
  categoryField?: string;
  valueFields?: string[]; // multi-select
  xField?: string;
  yField?: string;
};
function classifyColumns(schema: Record<string, string>, columns: string[]) {
  const numericRegex = /^(int|float|double|decimal|complex)/i;
  const categoricalRegex = /^(object|string|category)/i;
  const boolRegex = /^bool/i;
  const datetimeRegex = /^(datetime|timedelta|period)/i;

  const numeric: string[] = [];
  const categorical: string[] = [];
  const booleanCols: string[] = [];
  const datetime: string[] = [];
  const other: string[] = [];

  for (const [col, dtype] of Object.entries(schema)) {
    if (numericRegex.test(dtype) && columns.includes(col)) {
      numeric.push(col);
    } else if (categoricalRegex.test(dtype) && columns.includes(col)) {
      categorical.push(col);
    } else if (boolRegex.test(dtype) && columns.includes(col)) {
      booleanCols.push(col);
    } else if (datetimeRegex.test(dtype) && columns.includes(col)) {
      datetime.push(col);
    } else if (columns.includes(col)) {
      other.push(col); // extreme fallback
      console.warn(`⚠️ Unrecognized dtype for column "${col}": ${dtype}`);
    }
  }

  return { numeric, categorical, booleanCols, datetime, other };
}

function suggestChartType(
  schema: Record<string, string>,
  numericCols: string[],
  categoricalCols: string[]
): string {
  // If we have 1 categorical + 1 numeric → Pie or Bar is good
  if (categoricalCols.length >= 1 && numericCols.length === 1) {
    return 'pie';
  }

  // If we have 1 categorical + multiple numeric → Bar or Line
  if (categoricalCols.length >= 1 && numericCols.length > 1) {
    return 'bar';
  }

  // If we have 2+ numeric columns (no categorical) → Scatter
  if (categoricalCols.length === 0 && numericCols.length >= 2) {
    return 'scatter';
  }

  // If we only have 1 numeric column → Histogram-like (Bar)
  if (numericCols.length === 1) {
    return 'bar';
  }

  // fallback
  return 'bar';
}

export const ChartWizard: React.FC<ChartWizardProps> = ({
  data,
  columns,
  schema,
  onClose
}) => {
  const chartTypes = [
    'bar',
    'line',
    'pie',
    'doughnut',
    'polarArea',
    'radar',
    'scatter',
    'bubble'
  ] as const;
  type ChartType = (typeof chartTypes)[number];

  // const [chartType, setChartType] = useState<ChartType>('bar');

  const chartRef = React.useRef<any>(null);
  const originalRangeRef = useRef<{ x?: number; y?: number }>({});
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  // derive numeric/categorical columns from current data
  // const numericColumns = useMemo(
  //   () => columns.filter(c => !isNaN(Number(data?.[0]?.[c]))),
  //   [columns, data]
  // );
  // const categoricalColumns = useMemo(
  //   () => columns.filter(c => !numericColumns.includes(c)),
  //   [columns, numericColumns]
  // );

  const {
    numeric: numericColumns,
    categorical: categoricalColumns,
    booleanCols,
    datetime,
    other
  } = useMemo(() => classifyColumns(schema, columns), [schema, data, columns]);

  const initialSuggestion = suggestChartType(
    schema,
    numericColumns,
    categoricalColumns
  ) as ChartType;
  const [chartType, setChartType] = useState<ChartType>(initialSuggestion);

  useEffect(() => {
    const suggestion = suggestChartType(
      schema,
      numericColumns,
      categoricalColumns
    ) as ChartType;
    setChartType(prev => prev || suggestion);
  }, [schema, numericColumns.join(','), categoricalColumns.join(',')]);

  // store selections per chart type so switching restores previous choices
  // initial map will be populated lazily
  const [selections, setSelections] = useState<Record<string, SelectionShape>>(
    {}
  );

  // helper: pick safe defaults given available columns
  const getDefaults = (): SelectionShape => {
    const defaultCategory = categoricalColumns[0];
    const defaultValue = numericColumns[0] ? [numericColumns[0]] : [];
    const defaultX = numericColumns[0];
    const defaultY =
      numericColumns.length > 1
        ? numericColumns[1] ?? numericColumns[0]
        : numericColumns[0];

    
    return {
      categoryField: defaultCategory,
      valueFields: defaultValue,
      xField: defaultX,
      yField: defaultY
    };
  };

  // init the current chartType selection on first render (or when nothing saved)
  useEffect(() => {
    setSelections(prev => {
      if (prev[chartType]) return prev; // already have selection for this chartType
      return { ...prev, [chartType]: getDefaults() };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run only once at mount

  // Whenever columns/data change, sanitize all stored selections so invalid fields are removed
  useEffect(() => {
    setSelections(prev => {
      const next: Record<string, SelectionShape> = {};
      for (const key of Object.keys(prev)) {
        const s = prev[key] || {};
        next[key] = {
          categoryField: categoricalColumns.includes(s.categoryField ?? '')
            ? s.categoryField
            : categoricalColumns[0],
          valueFields:
            Array.isArray(s.valueFields) && s.valueFields.length > 0
              ? s.valueFields.filter(v => numericColumns.includes(v))
              : numericColumns.slice(0, 1),
          xField: numericColumns.includes(s.xField ?? '')
            ? s.xField
            : numericColumns[0],
          yField: numericColumns.includes(s.yField ?? '')
            ? s.yField
            : numericColumns.length > 1
            ? numericColumns[1]
            : numericColumns[0]
        };
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns.join('|'), data?.length]); // run when columns or data shape changes

  // convenience: current selection object for active chartType
  const current = selections[chartType] ?? getDefaults();

  // setters that update the per-chartType selection map (so switching chart types preserves choices)
  const updateCurrent = (patch: Partial<SelectionShape>) => {
    setSelections(prev => {
      const base = prev[chartType] ?? getDefaults();
      return { ...prev, [chartType]: { ...base, ...patch } };
    });
  };

  // create chartData (same logic but using the per-chartType state)
  const chartData = useMemo(() => {
    if (!data || data.length === 0) return null;
    const isScatter = chartType === 'scatter';
    const isBubble = chartType === 'bubble';
    const isAggregatable = ['pie', 'doughnut', 'polarArea'].includes(chartType);

    const { categoryField, valueFields = [], xField, yField } = current;

    // Scatter
    if (isScatter) {
      if (!xField || !yField) return null;
      return {
        datasets: [
          {
            label: `${yField} vs ${xField}`,
            data: data.map(item => ({ x: item[xField], y: item[yField] })),
            backgroundColor: VIBRANT_COLORS[0]
          }
        ]
      };
    }

    // Bubble
    if (isBubble) {
      if (!xField || !yField) return null;
      return {
        datasets: [
          {
            label: `${yField} vs ${xField}`,
            data: data.map(item => ({
              x: item[xField],
              y: item[yField],
              r: Math.max(5, Math.min(20, Number(item[yField]) / 10 || 5))
            })),
            backgroundColor: VIBRANT_COLORS[0]
          }
        ]
      };
    }

    // Aggregatable charts
    if (isAggregatable) {
      if (!categoryField || valueFields.length === 0) return null;
      const key = valueFields[0];
      const aggregated: Record<string, number> = {};
      data.forEach(item => {
        const c = item[categoryField];
        const v = parseFloat(item[key]);
        if (!isNaN(v)) aggregated[c] = (aggregated[c] || 0) + v;
      });
      return {
        labels: Object.keys(aggregated),
        datasets: [
          {
            label: key,
            data: Object.values(aggregated),
            backgroundColor: VIBRANT_COLORS,
            borderColor: VIBRANT_BORDERS,
            borderWidth: 1
          }
        ]
      };
    }

    // default (bar/line/radar) — multi-series possible
    if (!categoryField || valueFields.length === 0) return null;
    return {
      labels: data.map(item => item[categoryField]),
      datasets: valueFields.map((field, idx) => ({
        label: field,
        data: data.map(item => item[field]),
        backgroundColor: VIBRANT_COLORS[idx % VIBRANT_COLORS.length],
        borderColor: VIBRANT_BORDERS[idx % VIBRANT_BORDERS.length],
        borderWidth: 2
      }))
    };
  }, [data, chartType, current, VIBRANT_COLORS, VIBRANT_BORDERS]);

  const computeZoomPercentFromChart = (chart: any) => {
    try {
      if (!chart) return 100;
      const scales = chart.scales || {};
      const x = scales.x;
      const y = scales.y;

      const origXRange = originalRangeRef.current.x;
      const origYRange = originalRangeRef.current.y;

      // determine visible range
      const curXRange = x ? x.max - x.min : undefined;
      const curYRange = y ? y.max - y.min : undefined;

      // if we have both axes, take geometric mean for display clarity:
      if (origXRange && curXRange && origYRange && curYRange) {
        const rx = origXRange / curXRange;
        const ry = origYRange / curYRange;
        const avg = Math.sqrt(rx * ry); // average zoom factor
        return Math.round(avg * 100);
      }

      if (origXRange && curXRange)
        return Math.round((origXRange / curXRange) * 100);
      if (origYRange && curYRange)
        return Math.round((origYRange / curYRange) * 100);

      return 100;
    } catch (err) {
      return 100;
    }
  };

  // chart options (both axes linear for scatter-like charts)
  const chartOptions = useMemo(() => {
    const isScatterLike = ['scatter', 'bubble'].includes(chartType);
    const titleText = isScatterLike
      ? `Chart of ${current.yField ?? 'Y'} vs ${current.xField ?? 'X'}`
      : `Chart of ${(current.valueFields ?? []).join(', ') || 'Value(s)'} by ${
          current.categoryField ?? 'Category'
        }`;
    const options: any = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top' as const },
        title: { display: true, text: titleText },
        zoom: {
          zoom: {
            wheel: { enabled: true }, // zoom with mouse wheel
            pinch: { enabled: true }, // zoom with pinch gesture
            mode: 'xy', // allow both x and y zooming,
            onPan: ({ chart }: any) => {
              // update zoom percent during pan
              setZoomPercent(computeZoomPercentFromChart(chart));
            },
            onPanComplete: ({ chart }: any) => {
              setZoomPercent(computeZoomPercentFromChart(chart));
            }
          },
          pan: {
            enabled: true,
            mode: 'xy',
            modifierKey: 'shift', // hold shift to pan (keeps UX clean)
            onPan: ({ chart }: any) => {
              // update zoom percent during pan
              setZoomPercent(computeZoomPercentFromChart(chart));
            },
            onPanComplete: ({ chart }: any) => {
              setZoomPercent(computeZoomPercentFromChart(chart));
            }
          },

          limits: {
            x: { min: 'original', max: 'original' },
            y: { min: 'original', max: 'original' }
          }
        }
      },
      scales: {}
    };

    if (isScatterLike) {
      options.scales = {
        x: { type: 'linear' },
        y: { type: 'linear' }
      };
    } else {
      // for bar/line etc. x = category, y numeric
      options.scales = {
        x: { type: 'category' },
        y: { beginAtZero: true }
      };
    }
    return options;
  }, [chartType, current]);

  // small helpers to show helpful messages and disable controls when needed
  const noNumeric = numericColumns.length === 0;
  const noCategorical = categoricalColumns.length === 0;

  // render chart component
  const renderChart = () => {
    if (!chartData) {
      return (
        <div style={{ textAlign: 'center', paddingTop: '3rem', color: '#666' }}>
          <div>Please select valid fields to display the chart.</div>
          <div style={{ fontSize: 12, marginTop: 6 }}>
            {noNumeric && 'No numeric columns detected.'}
            {!noNumeric &&
              noCategorical &&
              ['bar', 'line', 'radar'].includes(chartType) &&
              'No categorical columns for X-axis.'}
          </div>
        </div>
      );
    }
    const commonProps = {
      data: chartData,
      options: chartOptions,
      ref: chartRef
    };
    switch (chartType) {
      case 'line':
        return <Line {...commonProps} />;
      case 'pie':
        return <Pie {...commonProps} />;
      case 'doughnut':
        return <Doughnut {...commonProps} />;
      case 'polarArea':
        return <PolarArea {...commonProps} />;
      case 'radar':
        return <Radar {...commonProps} />;
      case 'scatter':
        return <Scatter {...commonProps} />;
      case 'bubble':
        return <Bubble {...commonProps} />;
      case 'bar':
      default:
        return <Bar {...commonProps} />;
    }
  };

  // --- store original ranges once chart instance is available ---
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    // small timeout / next tick ensures scales are ready
    setTimeout(() => {
      try {
        const scales = chart.scales || {};
        const x = scales.x;
        const y = scales.y;
        if (x && typeof x.max === 'number' && typeof x.min === 'number') {
          originalRangeRef.current.x = x.max - x.min;
        }
        if (y && typeof y.max === 'number' && typeof y.min === 'number') {
          originalRangeRef.current.y = y.max - y.min;
        }
        // initialize percent
        setZoomPercent(computeZoomPercentFromChart(chart));
      } catch (err) {
        // ignore
      }
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartData /* when chartData changes at mount */]);

  // --- Programmatic zoom/pan handlers for toolbar buttons ---
  const zoomIn = (factor = 1.15) => {
    const chart = chartRef.current;
    if (!chart) return;
    // zoom API supports number or {x,y}
    chart.zoom({ x: factor, y: factor });
    setTimeout(() => setZoomPercent(computeZoomPercentFromChart(chart)), 16);
  };

  const zoomOut = (factor = 1 / 1.15) => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.zoom({ x: factor, y: factor });
    setTimeout(() => setZoomPercent(computeZoomPercentFromChart(chart)), 16);
  };

  const resetZoom = () => {
    const chart = chartRef.current;
    if (!chart) return;
    if (typeof chart.resetZoom === 'function') {
      chart.resetZoom(); // plugin method
      setTimeout(() => setZoomPercent(computeZoomPercentFromChart(chart)), 16);
    }
  };

  // UI handlers: update selection map instead of local ephemeral state
  const handleCategoryChange = (val?: string) =>
    updateCurrent({ categoryField: val });
  const handleValueFieldsChange = (vals: string[]) =>
    updateCurrent({ valueFields: vals });
  const handleXChange = (val?: string) => updateCurrent({ xField: val });
  const handleYChange = (val?: string) => updateCurrent({ yField: val });

  // put this helper near other helpers (inside the component)
  const getInitialSelectionForType = (next: ChartType): SelectionShape => {
    // If we already have stored selection for `next`, keep it
    if (selections[next]) return selections[next];

    // start with defaults
    const defaults = getDefaults();

    // the "current" selection is for the currently active chartType
    const curSel = selections[chartType] ?? current ?? {};

    // Helper to pick numeric preference from various places
    const pickNumeric = (
      ...candidates: (string | string[] | undefined)[]
    ): string | undefined => {
      for (const cand of candidates) {
        if (!cand) continue;
        if (Array.isArray(cand)) {
          // prefer first element that exists in numericColumns
          const found = cand.find(c => numericColumns.includes(c));
          if (found) return found;
        } else {
          if (numericColumns.includes(cand)) return cand;
        }
      }
      // fallback to first numeric column (or undefined if none)
      return numericColumns[0];
    };

    // For scatter / bubble: prefer existing numeric picks from current/valueFields
    if (next === 'scatter' || next === 'bubble') {
      // prefer: previously saved x/y for that next type -> current.valueFields -> current.xField/yField -> defaults
      const preferredX = pickNumeric(
        // selections[next] may be undefined — we've already checked existing above
        undefined,
        curSel.valueFields,
        curSel.xField,
        defaults.xField
      );

      const preferredY = pickNumeric(
        undefined,
        // prefer 2nd selected value if exists
        Array.isArray(curSel.valueFields) && curSel.valueFields.length > 1
          ? curSel.valueFields[1]
          : curSel.valueFields,
        curSel.yField,
        // If there's only one numeric column, prefer same as X so chart doesn't auto-change (you can also leave undefined)
        defaults.yField
      );

      return {
        categoryField: curSel.categoryField ?? defaults.categoryField,
        valueFields: curSel.valueFields ?? defaults.valueFields,
        xField: preferredX ?? defaults.xField,
        yField: preferredY ?? defaults.yField
      };
    }

    // For bar/line/radar etc: prefer existing valueFields/categoryField
    return {
      ...defaults,
      categoryField: curSel.categoryField ?? defaults.categoryField,
      valueFields: curSel.valueFields ?? defaults.valueFields,
      xField: curSel.xField ?? defaults.xField,
      yField: curSel.yField ?? defaults.yField
    };
  };

  // when switching chart type, ensure we have an entry in the selections map
  const handleChartTypeChange = (next: ChartType) => {
    setChartType(next);
    setSelections(prev => {
      if (prev[next]) return prev;
      const initial = getInitialSelectionForType(next);
      return { ...prev, [next]: initial };
    });
  };

  // const ChartToolbar = ({ onClose }: { onClose: () => void }) => (
  //   <div
  //     style={{
  //       display: 'flex',
  //       justifyContent: 'space-between',
  //       padding: 8,
  //       alignItems: 'center',
  //       position: 'relative'
  //     }}
  //   >
  //     <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
  //       <Button
  //         svgIcon={zoomInIcon}
  //         themeColor="primary"
  //         onClick={() => zoomIn(1.25)}
  //       >
  //         Zoom In
  //       </Button>
  //       <Button
  //         svgIcon={zoomOutIcon}
  //         themeColor="secondary"
  //         onClick={() => zoomOut(1 / 1.25)}
  //       >
  //         Zoom Out
  //       </Button>
  //       <Button
  //         svgIcon={arrowRotateCcwIcon}
  //         themeColor="info"
  //         onClick={resetZoom}
  //       >
  //         Reset
  //       </Button>
  //       <div style={{ marginLeft: 8, fontWeight: 600 }}>{zoomPercent}%</div>
  //     </div>

  //     <Button svgIcon={xIcon} themeColor="error" onClick={onClose}>
  //       Close
  //     </Button>
  //   </div>
  // );

  type ToolbarProps = {
    zoomPercent: number;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onReset: () => void;
    onClose: () => void;
    showLabels?: boolean; // optional, default false -> icon-only
  };

  // const ChartToolbar: React.FC<ToolbarProps> = ({
  //   zoomPercent,
  //   onZoomIn,
  //   onZoomOut,
  //   onReset,
  //   onClose,
  //   showLabels = false
  // }) => {
  //   return (
  //     <div
  //       style={{
  //         display: 'flex',
  //         justifyContent: 'space-between',
  //         alignItems: 'center',
  //         gap: 8,
  //         padding: 8
  //       }}
  //     >
  //       {/* left group: zoom controls */}
  //       <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
  //         <ButtonGroup>
  //           <Button
  //             size="small"
  //             svgIcon={zoomInIcon}
  //             themeColor="primary"
  //             onClick={onZoomIn}
  //             title="Zoom In"
  //             aria-label="Zoom in"
  //           >
  //             {showLabels ? 'Zoom In' : null}
  //           </Button>

  //           <Button
  //             size="small"
  //             svgIcon={zoomOutIcon}
  //             themeColor="secondary"
  //             onClick={onZoomOut}
  //             title="Zoom Out"
  //             aria-label="Zoom out"
  //           >
  //             {showLabels ? 'Zoom Out' : null}
  //           </Button>

  //           <Button
  //             size="small"
  //             svgIcon={arrowRotateCcwIcon}
  //             themeColor="info"
  //             onClick={onReset}
  //             title="Reset"
  //             aria-label="Reset zoom"
  //           >
  //             {showLabels ? 'Reset' : null}
  //           </Button>
  //         </ButtonGroup>

  //         {/* zoom percent — compact */}
  //         <div style={{ marginLeft: 10, fontWeight: 600, fontSize: 13 }}>
  //           {zoomPercent}%
  //         </div>
  //       </div>

  //       {/* right: close */}
  //       <div>
  //         <Button
  //           size="small"
  //           svgIcon={xIcon}
  //           themeColor="error"
  //           onClick={onClose}
  //           title="Close"
  //           aria-label="Close"
  //         >
  //           {showLabels ? 'Close' : null}
  //         </Button>
  //       </div>
  //     </div>
  //   );
  // };

  const ChartToolbar: React.FC<ToolbarProps> = ({
    zoomPercent,
    onZoomIn,
    onZoomOut,
    onReset,
    onClose,
    showLabels = false
  }) => {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          backgroundColor: 'var(--jp-layout-color2)', // Use JupyterLab theme color
          borderBottom: '1px solid var(--jp-border-color1)', // Use JupyterLab theme color
          gap: '16px',
          width: 'fit-content'
        }}
      >
        {/* --- Left Group: Zoom Controls --- */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ButtonGroup>
            <Button
              size="small"
              svgIcon={zoomOutIcon}
              onClick={onZoomOut}
              title="Zoom Out"
              aria-label="Zoom out"
              fillMode="flat" // Use "flat" for a cleaner look
              themeColor="primary"
            >
              {showLabels ? 'Zoom Out' : null}
            </Button>
            <Button
              size="small"
              svgIcon={zoomInIcon}
              onClick={onZoomIn}
              title="Zoom In"
              aria-label="Zoom in"
              fillMode="flat"
              themeColor="primary"
            >
              {showLabels ? 'Zoom In' : null}
            </Button>
          </ButtonGroup>

          {/* --- Zoom Percentage Indicator --- */}
          <div
            style={{
              minWidth: '50px', // Ensure consistent width
              textAlign: 'center',
              fontSize: '12px',
              color: 'var(--jp-ui-font-color2)',
              border: '1px solid var(--jp-border-color2)',
              borderRadius: '4px',
              padding: '2px 6px',
              backgroundColor: 'var(--jp-layout-color1)'
            }}
          >
            {Math.round(zoomPercent)}%
          </div>

          <Button
            size="small"
            svgIcon={arrowRotateCcwIcon}
            onClick={onReset}
            title="Reset View"
            aria-label="Reset zoom and pan"
            fillMode="flat"
            themeColor="primary"
          >
            {showLabels ? 'Reset' : null}
          </Button>
        </div>

        {/* --- Right Group: Close Button --- */}
        {/* <div>
        <Button
          size="small"
          svgIcon={xIcon}
          onClick={onClose}
          title="Close"
          aria-label="Close"
          fillMode="flat"
          themeColor="primary"
        />
      </div> */}
      </div>
    );
  };

  return (
    <Dialog title="Chart Wizard" onClose={onClose} width={920} height={680}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          height: '100%'
        }}
      >
        {/* Controls grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: 12,
            padding: 14,
            backgroundColor: 'var(--jp-layout-color2)',
            borderRadius: 6
          }}
        >
          {/* X / Category */}
          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
              {['scatter', 'bubble'].includes(chartType)
                ? 'X-Axis (numeric)'
                : 'Category (X-Axis)'}
            </label>
            <DropDownList
              style={{ width: '100%' }}
              data={
                ['scatter', 'bubble'].includes(chartType)
                  ? numericColumns
                  : categoricalColumns
              }
              value={
                ['scatter', 'bubble'].includes(chartType)
                  ? current.xField
                  : current.categoryField
              }
              onChange={e =>
                ['scatter', 'bubble'].includes(chartType)
                  ? handleXChange(e.target.value)
                  : handleCategoryChange(e.target.value)
              }
              disabled={
                ['scatter', 'bubble'].includes(chartType)
                  ? noNumeric
                  : noCategorical
              }
            />
            <div style={{ fontSize: 11, marginTop: 6, color: '#666' }}>
              {['scatter', 'bubble'].includes(chartType)
                ? noNumeric
                  ? 'Need at least one numeric column'
                  : `Numeric options: ${numericColumns.length}`
                : noCategorical
                ? 'Need one categorical column'
                : `Categorical options: ${categoricalColumns.length}`}
            </div>
          </div>

          {/* Y / Values */}
          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
              Y-Axis / Values
            </label>
            {!['scatter', 'bubble', 'polarArea', 'doughnut', 'pie'].includes(
              chartType
            ) ? (
              <MultiSelect
                style={{ width: '100%' }}
                data={numericColumns}
                value={current.valueFields ?? []}
                onChange={e => handleValueFieldsChange(e.target.value)}
                placeholder="Select one or more numeric columns..."
                disabled={noNumeric}
              />
            ) : (
              <DropDownList
                style={{ width: '100%' }}
                data={numericColumns}
                value={current.yField}
                onChange={e => handleYChange(e.target.value)}
                disabled={noNumeric}
              />
            )}
            <div style={{ fontSize: 11, marginTop: 6, color: '#666' }}>
              {noNumeric
                ? 'No numeric columns available'
                : 'Pick numeric column(s) for Y-axis'}
            </div>
          </div>

          {/* Chart Type */}
          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
              Chart Type
            </label>
            <DropDownList
              style={{ width: '100%' }}
              data={chartTypes as any}
              value={chartType}
              onChange={e => handleChartTypeChange(e.target.value as ChartType)}
            />
            <div style={{ fontSize: 11, marginTop: 6, color: '#666' }}>
              Switching chart types preserves previous choices
            </div>
          </div>
        </div>
        <ChartToolbar
          zoomPercent={zoomPercent}
          onZoomIn={() => zoomIn(1.25)}
          onZoomOut={() => zoomOut(1 / 1.25)}
          onReset={resetZoom}
          onClose={onClose}
          showLabels={false} // true if you want text next to icons
        />

        {/* Preview */}
        <div
          style={{
            flex: 1,
            padding: 12,
            borderRadius: 6,
            backgroundColor: 'var(--jp-layout-color1)'
          }}
        >
          {renderChart()}
        </div>
      </div>

      <DialogActionsBar>
        <Button themeColor="primary" onClick={onClose}>
          Close
        </Button>
      </DialogActionsBar>
    </Dialog>
  );
};

const ChartToolbar = ({
  onClose,
  chartRef
}: {
  onClose: () => void;
  chartRef: React.RefObject<any>;
}) => {
  const [zoom, setZoom] = useState(100); // percentage
  const panRef = useRef({ x: 0, y: 0 });
  const dragging = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 20, 300)); // limit max zoom 300%
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 20, 50)); // limit min zoom 50%
  };

  const handleResetZoom = () => {
    setZoom(100);
    panRef.current = { x: 0, y: 0 };
    if (chartRef.current) {
      chartRef.current.style.transform = 'translate(0px,0px) scale(1)';
    }
  };

  // Drag to pan
  const handleMouseDown = (e: React.MouseEvent) => {
    dragging.current = true;
    lastPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUp = () => {
    dragging.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current || !chartRef.current) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;

    panRef.current = {
      x: panRef.current.x + dx,
      y: panRef.current.y + dy
    };

    chartRef.current.style.transform = `translate(${panRef.current.x}px, ${
      panRef.current.y
    }px) scale(${zoom / 100})`;

    lastPos.current = { x: e.clientX, y: e.clientY };
  };

  // Apply zoom scaling
  React.useEffect(() => {
    if (chartRef.current) {
      chartRef.current.style.transform = `translate(${panRef.current.x}px, ${
        panRef.current.y
      }px) scale(${zoom / 100})`;
      chartRef.current.style.transformOrigin = 'center center';
    }
  }, [zoom]);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        padding: 8,
        alignItems: 'center'
      }}
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <Button
          onClick={handleZoomIn}
          svgIcon={zoomInIcon}
          themeColor="primary"
        >
          Zoom In
        </Button>
        <Button
          onClick={handleZoomOut}
          svgIcon={zoomOutIcon}
          themeColor="secondary"
        >
          Zoom Out
        </Button>
        <Button
          onClick={handleResetZoom}
          svgIcon={arrowRotateCcwIcon}
          themeColor="info"
        >
          Reset
        </Button>
        <span style={{ alignSelf: 'center', fontWeight: 600 }}>{zoom}%</span>
      </div>
      <Button onClick={onClose} svgIcon={xIcon} themeColor="error">
        Close
      </Button>

      {/* Overlay for dragging */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          cursor: dragging.current ? 'grabbing' : 'grab'
        }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
      />
    </div>
  );
};

// interface ColumnsButtonProps {
//   options: Record<string, boolean>;
//   onChange: (setting: string, state: boolean) => void;
// }
// // Columns show/hide
// const ColumnsButton: React.FC<ColumnsButtonProps> = props => {
//   return (
//     <ConfiguratorButtonBase<ConfigSetting>
//       {...props}
//       icon={columnsIcon}
//       title="Show/Hide Columns"
//     />
//   );
// };

// // ---------- ConfiguratorButton ----------
// type ConfigSetting = 'showFilterData';

// interface ConfiguratorButtonProps {
//   options: Record<ConfigSetting, boolean>;
//   onChange: (setting: ConfigSetting, state: boolean) => void;
// }

// // Settings button
// const ConfiguratorButton: React.FC<ConfiguratorButtonProps> = props => {
//   return (
//     <ConfiguratorButtonBase<ConfigSetting>
//       {...props}
//       icon={gearIcon}
//       title="Settings"
//     />
//   );
// };

// // Button showing popup with all properties of an object
// // props.options is the object with the properties that will be rendered in the checkbox list
// // props.icon is the name of the button icon
// // props.title sets the title of the button
// // props.onChange returns the toggled option/property

// // ---------- ConfiguratorButtonBase ----------
// interface ConfiguratorButtonBaseProps<T extends string = string> {
//   onChange: (setting: T, state: boolean) => void;
//   options: Record<T, boolean>;
//   icon: SVGIcon;
//   title: string;
// }

// const ConfiguratorButtonBase = <T extends string>(
//   props: ConfiguratorButtonBaseProps<T>
// ) => {
//   const anchor = React.useRef(null);
//   const [show, setShow] = React.useState(false);
//   const onClick = () => {
//     setShow(!show);
//   };

//   const onChange = (ev: any) => {
//     let setting = ev.target.element.attributes['data-attr'].value;
//     props.onChange(setting, ev.value);
//   };

//   React.useEffect(() => {
//     const onMouseDown = (event: MouseEvent) => {
//       let wrappingEl = document.querySelector('.configurator-wrap-element');
//       if (wrappingEl && !wrappingEl.contains(event.target as Node)) {
//         setShow(false);
//       }
//     };

//     window.addEventListener('mousedown', onMouseDown);
//     return () => window.removeEventListener('mousedown', onMouseDown);
//   }, []);

//   const TOOLBAR_BUTTON_TYPE = 'primary';

//   return (
//     <React.Fragment>
//       <span ref={anchor} title={props.title}>
//         <Button
//           onClick={onClick}
//           themeColor={TOOLBAR_BUTTON_TYPE}
//           svgIcon={props.icon}
//           size="small"
//         ></Button>
//       </span>
//       <Popup
//         margin={{ vertical: 10, horizontal: 0 }}
//         anchor={anchor.current}
//         anchorAlign={{ vertical: 'bottom', horizontal: 'right' }}
//         popupAlign={{ vertical: 'top', horizontal: 'right' }}
//         show={show}
//       >
//         <div
//           className="configurator-wrap-element"
//           style={{
//             padding: '10px',
//             backgroundColor: '#fefefe',
//             border: '1px solid #ddd'
//           }}
//         >
//           <div style={{ paddingBottom: '5px' }}>{props.title}:</div>
//           <div>
//             {Object.keys(props.options).map((setting, index) => {
//               const key = setting as T; // assert type
//               let checked =
//                 props.options[key] != null && props.options[key] !== false;
//               return (
//                 <div style={{ padding: '3px 5px 5px 0px' }} key={index}>
//                   <div style={{ width: '20px', display: 'inline-block' }}>
//                     <Checkbox
//                       value={checked}
//                       onChange={onChange}
//                       data-attr={setting}
//                     />
//                   </div>{' '}
//                   {setting.charAt(0).toUpperCase() + setting.slice(1)}
//                 </div>
//               );
//             })}
//           </div>
//         </div>
//       </Popup>
//     </React.Fragment>
//   );
// };
