import { jsPDF } from 'jspdf';
import type { ExamResult, StudyMaterialItem, TestPaper } from '../types';
import { formatTimer } from './examMath';

const PAGE_MARGIN = 18;
const LINE_HEIGHT = 5.4;

function sanitizePdfText(input: string): string {
  // jsPDF's built-in Helvetica supports Latin-1; convert common LaTeX & Unicode math symbols cleanly
  return input
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, 'sqrt($1)')
    .replace(/\\times/g, ' x ')
    .replace(/\\div/g, ' / ')
    .replace(/\\cdot/g, ' * ')
    .replace(/\\pm/g, '+/-')
    .replace(/\\leq|\\le/g, '<=')
    .replace(/\\geq|\\ge/g, '>=')
    .replace(/\\neq|\\ne/g, '!=')
    .replace(/\\approx/g, '~=')
    .replace(/\\infty/g, 'infinity')
    .replace(/\\rightarrow|\\to/g, '->')
    .replace(/\\Rightarrow/g, '=>')
    .replace(/\\Delta/g, 'Delta ')
    .replace(/\\alpha/g, 'alpha')
    .replace(/\\beta/g, 'beta')
    .replace(/\\gamma/g, 'gamma')
    .replace(/\\theta/g, 'theta')
    .replace(/\\lambda/g, 'lambda')
    .replace(/\\mu/g, 'mu')
    .replace(/\\pi/g, 'pi')
    .replace(/\\sigma/g, 'sigma')
    .replace(/\\omega/g, 'omega')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\left|\\right/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u21D2/g, '=>')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00F7/g, '/')
    .replace(/\u2212/g, '-')
    .replace(/\u00B2/g, '^2')
    .replace(/\u00B3/g, '^3')
    .replace(/\u2022/g, '-')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`{1,3}/g, '');
}

function createWriter(title: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  let y = PAGE_MARGIN;

  const ensureSpace = (needed = 12) => {
    if (y + needed > pageHeight - PAGE_MARGIN) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
  };

  const writeHeading = (text: string, size = 15, spaceAfter = 3) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(17, 24, 39);
    const lines = doc.splitTextToSize(sanitizePdfText(text), contentWidth);
    ensureSpace(lines.length * (size * 0.45) + spaceAfter);
    doc.text(lines, PAGE_MARGIN, y);
    y += lines.length * (size * 0.45) + spaceAfter;
  };

  const writeSubheading = (text: string, size = 11, spaceAfter = 2) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(sanitizePdfText(text), contentWidth);
    ensureSpace(lines.length * 5.2 + spaceAfter);
    doc.text(lines, PAGE_MARGIN, y);
    y += lines.length * 5.2 + spaceAfter;
  };

  const writeBody = (text: string, size = 10, color: [number, number, number] = [31, 41, 55], indent = 0) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const paragraphs = sanitizePdfText(text).split(/\r?\n/);
    for (const para of paragraphs) {
      if (!para.trim()) {
        y += 2.2;
        continue;
      }
      const lines = doc.splitTextToSize(para, contentWidth - indent);
      for (const line of lines) {
        ensureSpace(LINE_HEIGHT + 2);
        doc.text(line, PAGE_MARGIN + indent, y);
        y += LINE_HEIGHT * (size / 10);
      }
      y += 1.2;
    }
  };

  const writeDivider = () => {
    ensureSpace(6);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y);
    y += 5;
  };

  const addFooter = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i += 1) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text(`HELPER · ${sanitizePdfText(title)}`, PAGE_MARGIN, pageHeight - 9);
      doc.text(`Page ${i} of ${pages}`, pageWidth - PAGE_MARGIN, pageHeight - 9, { align: 'right' });
    }
  };

  const space = (mm: number) => {
    y += mm;
  };

  return { doc, writeHeading, writeSubheading, writeBody, writeDivider, addFooter, space, ensureSpace, getY: () => y };
}

export function exportQuestionPaperPdf(paper: TestPaper): void {
  const w = createWriter(paper.title);
  w.writeHeading(paper.title, 16, 2);
  w.writeBody(
    `${paper.subject}  |  ${paper.academicLevel}${paper.boardOrUniversity ? `  |  ${paper.boardOrUniversity}` : ''}  |  ${paper.examType}`,
    9.5,
    [71, 85, 105]
  );
  w.writeBody(
    `Maximum Marks: ${paper.totalMarks}    |    Time Allowed: ${paper.durationMinutes} minutes    |    Difficulty: ${paper.difficulty}`,
    10,
    [17, 24, 39]
  );
  if (paper.chapters) {
    w.writeBody(`Syllabus / Chapters: ${paper.chapters}`, 9.5, [71, 85, 105]);
  }
  w.writeDivider();

  if (paper.generalInstructions.length > 0) {
    w.writeSubheading('General Instructions', 10.5, 1.5);
    paper.generalInstructions.forEach((inst, idx) => {
      w.writeBody(`${idx + 1}. ${inst}`, 9.5, [51, 65, 85], 3);
    });
    w.writeDivider();
  }

  let currentSection = '';
  for (const q of paper.questions) {
    if (q.section && q.section !== currentSection) {
      currentSection = q.section;
      w.space(2);
      w.writeSubheading(currentSection, 11.5, 2.5);
    }
    w.ensureSpace(18);
    w.writeSubheading(`Q${q.number}.  [${q.format} · ${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}]`, 10, 1);
    w.writeBody(q.prompt, 10, [17, 24, 39], 4);
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt) => w.writeBody(opt, 9.5, [51, 65, 85], 8));
    }
    if (q.diagramHint) {
      w.writeBody(`Diagram Reference: ${q.diagramHint}`, 9, [100, 116, 139], 4);
    }
    w.space(2.5);
  }

  w.addFooter();
  const safeName = paper.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  w.doc.save(`${safeName || 'test-paper'}-question-paper.pdf`);
}

export function exportAnswerKeyPdf(paper: TestPaper): void {
  const w = createWriter(`${paper.title} - Answer Key`);
  w.writeHeading(`${paper.title} — Answer Key & Marking Scheme`, 15, 2);
  w.writeBody(
    `${paper.subject}  |  ${paper.academicLevel}  |  Total Marks: ${paper.totalMarks}  |  Difficulty: ${paper.difficulty}`,
    9.5,
    [71, 85, 105]
  );
  w.writeDivider();

  for (const q of paper.questions) {
    w.ensureSpace(22);
    w.writeSubheading(`Q${q.number}. (${q.marks} ${q.marks === 1 ? 'mark' : 'marks'} · ${q.topic} · ${q.difficulty})`, 10.5, 1);
    w.writeBody(`Answer: ${q.correctAnswer}`, 9.8, [15, 23, 42], 3);
    if (q.markingScheme) {
      w.writeBody(`Marking Scheme: ${q.markingScheme}`, 9.2, [51, 65, 85], 3);
    }
    if (q.explanation) {
      w.writeBody(`Explanation: ${q.explanation}`, 9.2, [71, 85, 105], 3);
    }
    w.space(2.5);
  }

  w.addFooter();
  const safeName = paper.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  w.doc.save(`${safeName || 'test-paper'}-answer-key.pdf`);
}

export function exportStudyMaterialPdf(item: StudyMaterialItem): void {
  const w = createWriter(item.title);
  w.writeHeading(item.title, 16, 2);
  w.writeBody(
    `${item.type}  |  ${item.subject}  |  ${item.academicLevel}  |  ${item.language}`,
    9.5,
    [71, 85, 105]
  );
  w.writeDivider();

  if (item.flashcards && item.flashcards.length > 0) {
    item.flashcards.forEach((fc, idx) => {
      w.ensureSpace(16);
      w.writeSubheading(`Card ${idx + 1}: ${fc.front}`, 10.5, 1);
      w.writeBody(`Answer: ${fc.back}`, 9.8, [30, 41, 59], 3);
      if (fc.hint) {
        w.writeBody(`Hint: ${fc.hint}`, 9, [100, 116, 139], 3);
      }
      w.space(2);
    });
  } else {
    const cleaned = item.content.replace(/^#{1,4}\s+/gm, '\n');
    w.writeBody(cleaned, 10, [30, 41, 59]);
  }

  w.addFooter();
  const safeName = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  w.doc.save(`${safeName || 'study-material'}.pdf`);
}

export function exportPerformanceReportPdf(result: ExamResult): void {
  const w = createWriter(`${result.paperTitle} - Performance Report`);
  w.writeHeading(`Performance Report: ${result.paperTitle}`, 15, 2);
  w.writeBody(
    `${result.subject}  |  ${result.academicLevel}  |  ${result.difficulty}  |  Completed ${new Date(result.completedAt).toLocaleString()}`,
    9.5,
    [71, 85, 105]
  );
  w.writeDivider();

  w.writeSubheading('Score Summary', 11.5, 1.5);
  w.writeBody(
    `Marks Obtained: ${result.totalMarksObtained} / ${result.maxMarks} (${result.percentage}%)\n` +
      `Time Spent: ${formatTimer(result.durationSpentSeconds)}\n` +
      `Correct: ${result.correctCount}   |   Partial: ${result.partialCount}   |   Incorrect: ${result.incorrectCount}   |   Unanswered: ${result.unansweredCount}`,
    10,
    [17, 24, 39],
    2
  );

  if (result.strongTopics.length > 0) {
    w.space(2);
    w.writeSubheading('Strong Topics', 10.5, 1);
    w.writeBody(result.strongTopics.join(', '), 9.5, [5, 150, 105], 2);
  }
  if (result.weakTopics.length > 0) {
    w.space(2);
    w.writeSubheading('Topics Requiring Practice', 10.5, 1);
    w.writeBody(result.weakTopics.join(', '), 9.5, [220, 38, 38], 2);
  }

  w.space(2);
  w.writeSubheading('Recommendations', 10.5, 1);
  result.recommendations.forEach((rec, i) => w.writeBody(`${i + 1}. ${rec}`, 9.5, [51, 65, 85], 2));
  w.writeDivider();

  w.writeSubheading('Question-by-Question Review', 11.5, 2);
  for (const ev of result.evaluations) {
    w.ensureSpace(22);
    w.writeSubheading(
      `Q${ev.number} · ${ev.topic} · ${ev.obtainedMarks}/${ev.maxMarks} marks (${ev.status.toUpperCase()})`,
      10,
      1
    );
    w.writeBody(`Your Answer: ${ev.userAnswer || '(Unanswered)'}`, 9.3, [51, 65, 85], 3);
    w.writeBody(`Expected Answer: ${ev.correctAnswer}`, 9.3, [17, 24, 39], 3);
    w.writeBody(`Feedback: ${ev.feedback}`, 9.2, [71, 85, 105], 3);
    w.space(2);
  }

  w.addFooter();
  const safeName = result.paperTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  w.doc.save(`${safeName || 'exam'}-performance-report.pdf`);
}
