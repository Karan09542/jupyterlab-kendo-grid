import pandas as pd
import numpy as np
from IPython.display import display
import json

# This is the custom mime type your frontend will recognize.
KENDO_GRID_MIME_TYPE = "application/vnd.kendogrid.v1+json"

def show_kendo(df: pd.DataFrame):
    """
    Displays a pandas DataFrame as an interactive Kendo Grid in JupyterLab.
    """
    if not isinstance(df, pd.DataFrame):
        raise TypeError("show_kendo() only works with pandas DataFrames.")

    # Convert the DataFrame to a JSON format that the frontend can read.
    # data_json = df.to_json(orient="records")

    def safe_json(df: pd.DataFrame):
        return (
            df.replace({np.nan: "NaN", np.inf: "inf", -np.inf: "-inf"})
            .to_dict(orient="records")
        )
    payload = {
        "schema": {col: str(dtype) for col, dtype in df.dtypes.items()},
        "data": safe_json(df),
        "columns": list(df.columns) 
    }

    # Create the display data object.
    display_data = {
        KENDO_GRID_MIME_TYPE: payload,
        "text/plain": repr(df)
        # "text/plain": str(df.replace({np.nan: "NaN", np.inf: "inf", -np.inf: "-inf"}))
    }

    # Send the data to the frontend.
    display(display_data, raw=True)

# You can also add a version here if you want
__version__ = "0.1.0"