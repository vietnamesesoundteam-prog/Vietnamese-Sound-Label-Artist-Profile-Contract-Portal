import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export async function exportContractPdf(sourceEl: HTMLElement, shortCode: string): Promise<void> {
  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.removeAttribute('id');
  clone.style.position = 'absolute';
  clone.style.left = '-9999px';
  clone.style.top = '0';
  clone.style.width = '680px';
  clone.style.backgroundColor = '#ffffff';
  clone.style.color = '#000000';
  clone.style.zIndex = '-1';

  const signedLabel = `Đã xác nhận điện tử ngày ${new Date().toLocaleDateString('vi-VN')}`;
  clone.querySelectorAll('.sgn').forEach((node) => {
    node.textContent = signedLabel;
  });

  document.body.append(clone);

  try {
    await document.fonts.ready;
    const canvas = await html2canvas(clone, {
      scale: 2,
      backgroundColor: '#ffffff',
      scrollX: 0,
      scrollY: 0,
    });

    const originTop = clone.getBoundingClientRect().top;
    const totalHeight = clone.scrollHeight;
    const pageContentHeight = 1009;

    const getBounds = (el: Element): [number, number] => {
      const rect = el.getBoundingClientRect();
      return [rect.top - originTop, rect.bottom - originTop];
    };

    const blockBounds = Array.from(clone.querySelectorAll('p, tr, li'))
      .filter((el) => {
        const htmlEl = el as HTMLElement;
        return htmlEl.offsetParent !== null && (el.tagName !== 'P' || !el.closest('td, th, li'));
      })
      .map(getBounds);

    const pageBreaks = Array.from(clone.querySelectorAll('.pb'))
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => getBounds(el)[0]);

    const breaks: number[] = [0];
    let cursor = 0;
    while (cursor < totalHeight) {
      const limit = cursor + pageContentHeight;
      if (limit >= totalHeight) {
        breaks.push(totalHeight);
        break;
      }
      const forcedBreak = pageBreaks.find((top) => top > cursor + 5 && top <= limit);
      let nextEnd =
        forcedBreak ??
        Math.max(
          0,
          ...blockBounds.map(([, bottom]) => bottom).filter((bottom) => bottom <= limit && bottom > cursor + 60)
        );
      if (!nextEnd) nextEnd = limit;
      breaks.push(nextEnd);
      cursor = nextEnd;
    }

    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const totalPages = breaks.length - 1;

    for (let i = 0; i < totalPages; i += 1) {
      const startY = breaks[i];
      const endY = breaks[i + 1];
      const sliceHeight = Math.max(1, endY - startY);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight * 2;
      const ctx = pageCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          canvas,
          0,
          startY * 2,
          canvas.width,
          sliceHeight * 2,
          0,
          0,
          canvas.width,
          sliceHeight * 2
        );
      }

      if (i > 0) pdf.addPage();
      pdf.addImage(
        pageCanvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        15,
        15,
        180,
        (sliceHeight * 180) / 680
      );
      pdf.setFont('times', 'normal');
      pdf.setFontSize(9);
      pdf.text(`Trang ${i + 1}/${totalPages}`, 105, 290, { align: 'center' });
    }

    const safeCode = shortCode ? shortCode.replace(/[^A-Za-z0-9-_]/g, '') : 'VSL';
    pdf.save(`Hop-dong-VSL-${safeCode}.pdf`);
  } finally {
    clone.remove();
  }
}
