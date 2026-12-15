import { it, expect } from 'vitest';
import { generateExport } from '../../src/platform/core/exports/generate.js';

it('keeps spreadsheet formulas in CSV cells as text', async () => {
    const out = await generateExport({
        title: 't', columns: [{ key: 'name', label: 'Name' }, { key: 'amount', label: 'Amount', numeric: true }],
        rows: [{ name: '=HYPERLINK("http://x","y")', amount: -5 }, { name: '@SUM(A1)', amount: '+1' }, { name: 'Reyes, Ana', amount: 12.5 }],
    }, 'csv');
    expect(out.buffer.toString().split('\n')).toEqual([
        '"Name","Amount"',
        '"\'=HYPERLINK(""http://x"",""y"")",-5',
        '"\'@SUM(A1)",1',
        '"Reyes, Ana",12.5',
    ]);
});
