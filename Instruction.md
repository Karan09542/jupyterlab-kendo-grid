# 📖 Instructions: JupyterLab Kendo Grid Extension

This document provides detailed setup and usage instructions for the **JupyterLab Kendo Grid Extension for Pandas DataFrames**.

ClickToSeeVideo[![Image](demo.png)](https://www.youtube.com/watch?v=azxmUiqGYFg)

---

## 📊 Overview

The extension integrates the **KendoReact Data Grid** into **JupyterLab**, allowing developers to interactively explore Pandas DataFrames without leaving the notebook.

Key features:  
- 🔎 Filter, sort, and search data  
- 📋 Select specific or rectangular ranges of cells  
- 📑 Copy data in multiple formats  
- ➕ Include or exclude columns easily  
- 📊 Visualize data with charts (bar, pie, scatter) using **react-chartjs-2**  

---

## 🚀 Installation Steps

Clone the repository and run these commands inside the project root:

```bash
# Install JavaScript dependencies
jlpm install

# Install the Python package in editable mode
pip install -e .

# Clean and build frontend assets
jlpm run clean:lib
jlpm run build:lib
jlpm build

# Rebuild JupyterLab
jupyter lab build

# Start JupyterLab
jupyter lab

```


---

## 🔑 Telerik License Key

This project uses **KendoReact**, which requires a valid Telerik license.  

- Do **not** commit or publish your `telerik.txt` file.  
- Add `telerik.txt` to `.gitignore`.  
- Place your personal `telerik.txt` file in the root directory.  
- You can get a free Telerik license by signing up on their website.  
- See Telerik’s [license setup guide](https://www.telerik.com/kendo-react-ui/components/my-license/) for details.  

⚠️ Without a valid license, KendoReact may throw warnings or fail to run.  

---

## ⚠️ Notes

- ✅ Tested with **JupyterLab 4** and **KendoReact v7**  
- ❌ KendoReact Charts currently have compatibility issues, so **react-chartjs-2** is used instead for chart rendering  
