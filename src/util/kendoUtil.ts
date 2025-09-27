 export const renderCellValue = (value: any): string => {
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

  export function getNestedValue(
  fieldName: string,
  dataItem: Record<string, any>
): any {
  const path = (fieldName || '').split('.');
  let data = dataItem;
  path.forEach(p => {
    data = data ? data[p] : undefined;
  });

  return data;
}
