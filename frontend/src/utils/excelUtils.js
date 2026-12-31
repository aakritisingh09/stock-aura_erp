import ExcelJS from "exceljs";

export async function exportToExcel({ fileName, sheetName, columns, rows }) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width || 22,
  }));

  rows.forEach((row) => worksheet.addRow(row));

  const header = worksheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4580B8" },
  };

  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function importFromExcel(file) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  const worksheet = workbook.worksheets[0];

  if (!worksheet || worksheet.rowCount < 2) {
    throw new Error("Excel file is empty or has no data rows.");
  }

  const headers = worksheet.getRow(1).values
    .slice(1)
    .map((header) => String(header || "").trim());

  const rows = [];

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const record = {};
    headers.forEach((header, index) => {
      const value = row.getCell(index + 1).value;
      record[header] = value?.text ?? value ?? "";
    });

    if (Object.values(record).some((value) => value !== "")) {
      rows.push(record);
    }
  });

  return { headers, rows };
}
