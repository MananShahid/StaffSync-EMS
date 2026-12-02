import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";

import { payslipsDir } from "./files.js";

// Pay slips are private: they are written to the data folder and served only
// through the authenticated download route, never through /uploads.

// Generates a professional PDF pay slip and returns { fileName, filePath }
export const generatePayslipPDF = async ({ employee, payroll, company = "Nova Dynamics (Pvt) Ltd" }) => {
  const fileName = `payslip-${payroll.period}-${employee.employeeCode}.pdf`;
  const filePath = path.join(payslipsDir, fileName);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header band
    doc.rect(0, 0, doc.page.width, 110).fill("#4f46e5");
    doc.fill("#ffffff").font("Helvetica-Bold").fontSize(22).text(company, 50, 30);
    doc.font("Helvetica").fontSize(11).text("PAY SLIP", 50, 60);
    doc.fontSize(11).text(`Period: ${payroll.period}`, 400, 60, { width: 145, align: "right" });
    doc.fontSize(9).text(`Generated ${new Date(payroll.generatedAt).toLocaleDateString()}`, 400, 78, { width: 145, align: "right" });

    // Employee info block
    let y = 140;
    doc.fill("#111827").font("Helvetica-Bold").fontSize(13).text(employee.fullName, 50, y);
    doc.font("Helvetica").fontSize(10).fill("#374151");
    y += 18;
    doc.text(`${employee.employeeCode}  •  ${employee.designation}  •  ${employee.department}`, 50, y);
    y += 16;
    doc.text(`Joining Date: ${employee.joiningDate ? new Date(employee.joiningDate).toLocaleDateString() : "—"}`, 50, y);
    doc.text(`Payment Date: ${new Date(payroll.generatedAt).toLocaleDateString()}`, 300, y);

    // Attendance summary strip
    y += 40;
    doc.rect(50, y, 495, 46).fill("#eef2ff");
    doc.fill("#312e81").fontSize(9);
    const cols = [
      ["Present Days", String(payroll.presentDays)],
      ["Paid Leave", String(payroll.leaveDaysPaid)],
      ["Unpaid Leave", String(payroll.unpaidLeaveDays)],
      ["Overtime", `${payroll.overtimeHours}h`],
    ];
    cols.forEach(([label, value], i) => {
      const x = 70 + i * 125;
      doc.font("Helvetica").text(label, x, y + 10);
      doc.font("Helvetica-Bold").fontSize(12).text(value, x, y + 25);
      doc.fontSize(9).font("Helvetica");
    });

    // Earnings & deductions table
    y += 70;
    const tableRow = (label, amount, bold = false) => {
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(10).fill("#111827").text(label, 60, y, { width: 300 });
      doc.text(`${amount.toLocaleString()} PKR`, 350, y, { width: 180, align: "right" });
      y += 20;
    };

    doc.rect(50, y - 8, 495, 24).fill("#f3f4f6");
    doc.font("Helvetica-Bold").fontSize(10).fill("#111827");
    doc.text("Earnings", 60, y, { width: 300 });
    doc.text("Amount", 350, y, { width: 180, align: "right" });
    y += 30;

    tableRow("Base Salary", payroll.baseSalary, true);
    payroll.components.filter((c) => c.type === "earning").forEach((c) => tableRow(c.label, c.amount));
    (payroll.adjustments || [])
      .filter((a) => a.type === "earning")
      .forEach((a) => tableRow(`Adjustment: ${a.label}`, a.amount));

    y += 6;
    doc.moveTo(50, y).lineTo(545, y).strokeColor("#e5e7eb").stroke();
    y += 12;
    tableRow("Gross Salary", payroll.grossSalary, true);

    y += 14;
    doc.rect(50, y - 8, 495, 24).fill("#fef2f2");
    doc.font("Helvetica-Bold").fontSize(10).fill("#991b1b");
    doc.text("Deductions", 60, y);
    doc.text("Amount", 350, y, { width: 180, align: "right" });
    y += 30;

    doc.fill("#111827");
    const deductions = [
      ...payroll.components.filter((c) => c.type === "deduction"),
      ...(payroll.adjustments || [])
        .filter((a) => a.type === "deduction")
        .map((a) => ({ label: `Adjustment: ${a.label}`, amount: a.amount })),
    ];
    if (deductions.length === 0) tableRow("No deductions this period", 0);
    else deductions.forEach((c) => tableRow(c.label, c.amount));
    tableRow("Total Deductions", payroll.totalDeductions, true);

    // Net pay band
    y += 16;
    doc.rect(50, y, 495, 42).fill("#ecfdf5");
    doc.fill("#065f46").font("Helvetica-Bold").fontSize(11).text("NET SALARY", 65, y + 14);
    doc.fontSize(15).text(`${payroll.netSalary.toLocaleString()} PKR`, 350, y + 12, { width: 180, align: "right" });

    // Footer
    doc.fill("#9ca3af").font("Helvetica").fontSize(8)
      .text("This is a system-generated pay slip and does not require a signature.", 50, doc.page.height - 80, {
        width: 495, align: "center", lineBreak: false,
      });

    doc.end();
    stream.on("finish", () => resolve({ fileName, filePath }));
    stream.on("error", reject);
  });
};
