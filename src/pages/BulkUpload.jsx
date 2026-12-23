import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import { Icon, useToast } from '../components/UI.jsx';

const TEMPLATE_HEADER = [
  'Handle',
  'Title',
  'Body (HTML)',
  'Vendor',
  'Type',
  'Tags',
  'Published',
  'Option1 Name',
  'Option1 Value',
  'Variant SKU',
  'Variant Grams',
  'Variant Inventory Qty',
  'Variant Price',
  'Variant Compare At Price',
  'Image Src',
  'Status',
];

const TEMPLATE_ROW = [
  'hss-drill-bit-set',
  'HSS Twist Drill Bit Set (1-10mm, 19 pcs)',
  '&lt;p&gt;Cobalt coated HSS drill bits for steel, wood and plastic.&lt;/p&gt;',
  'Sharma Tools',
  'Drill bits',
  'hss, cobalt, metal drilling',
  'TRUE',
  'Size',
  '1-10mm',
  'MT-DRILL-01',
  '480',
  '120',
  '649',
  '899',
  'https://example.com/drill-set.jpg',
  'active',
];

const SAMPLE_CSV = `${TEMPLATE_HEADER.join(',')}\n${TEMPLATE_ROW.map((cell) => `"${cell}"`).join(',')}\n`;
const COLUMN_NAMES = TEMPLATE_HEADER.join(',');

export default function BulkUpload() {
  const { profileComplete } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const readFile = (file) => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      toast.error('Please choose a .csv file.');
      return;
    }
    if (file.size > 2_000_000) {
      toast.error('That file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsv(String(reader.result || ''));
      setFileName(file.name);
      setResult(null);
    };
    reader.readAsText(file);
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mechitrakar-shopify-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.info('Template downloaded. Keep the column names unchanged.');
  };

  const upload = async () => {
    if (!csv.trim()) {
      toast.error('Paste CSV content or choose a file first.');
      return;
    }
    setUploading(true);
    setResult(null);
    try {
      const data = await api('/seller/products/bulk', { method: 'POST', body: { csv } });
      setResult(data);
      if (data.created > 0 || data.updated > 0) {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } catch (err) {
      setResult({ ok: false, created: 0, skipped: 0, errors: [{ row: 0, message: err.message }], message: err.message });
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  if (!profileComplete) return <ProfileGate message="Complete your profile to import your catalogue." />;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Bulk upload products</h2>
          <p>Import your catalogue using the Marketplace product export format.</p>
        </div>
        <div className="page__actions">
          <button type="button" className="btn btn--outline" onClick={downloadTemplate}>
            <Icon name="download" size={16} /> Download template
          </button>
          <Link className="btn btn--ghost" to="/products">
            Back to catalogue
          </Link>
        </div>
      </div>

      <div className="bulk-grid">
        <div className="card">
          <div className="card__head">
            <div>
              <h3>Upload CSV</h3>
              <p>Export from your store admin → Products → Export → All products → Plain CSV.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="stack">
              <div
                className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  readFile(e.dataTransfer.files?.[0]);
                }}
              >
                <Icon name="upload" size={26} />
                <strong>{fileName || 'Drag and drop your Marketplace CSV'}</strong>
                <span>or click to browse · up to 500 products and 2 MB</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(e) => readFile(e.target.files?.[0])}
                />
              </div>

              <div className="field">
                <div className="field__label-row">
                  <label htmlFor="csv">Or paste CSV content</label>
                  <span className="tip">
                    <button type="button" className="tip__btn" aria-label="About the CSV format">
                      <Icon name="info" size={15} />
                    </button>
                    <span className="tip__bubble">
                      The first row must contain the Marketplace column names. Products are matched by Variant SKU;
                      existing SKUs are skipped instead of duplicated.
                    </span>
                  </span>
                </div>
                <textarea
                  id="csv"
                  className="input mono"
                  style={{ minHeight: 150, fontSize: 12 }}
                  placeholder="Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Inventory Qty,Variant Price,…"
                  value={csv}
                  onChange={(e) => {
                    setCsv(e.target.value);
                    setFileName('');
                    setResult(null);
                  }}
                />
              </div>

              <div className="row-between">
                <span className="form-note">
                  {csv ? `${csv.split('\n').length - 1} data row(s) detected` : 'No file selected yet'}
                </span>
                <button type="button" className="btn btn--primary" onClick={upload} disabled={uploading || !csv.trim()}>
                  {uploading ? 'Importing…' : 'Import products'}
                  <Icon name="chevronRight" size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card__head">
              <h3>Supported columns</h3>
            </div>
            <div className="card__body">
              <p className="form-note" style={{ marginBottom: 10 }}>
                Only these columns are read. Missing columns are ignored, so a full Marketplace export works as-is.
              </p>
              <div className="stack" style={{ gap: 6 }}>
                {[
                  ['Handle', 'Rows with the same handle become one product with variants'],
                  ['Title', 'Product name; variant options (Size / Color) are added to each variant'],
                  ['Body (HTML)', 'Description; HTML is stripped'],
                  ['Vendor, Type, Tags', 'Brand, product type and search keywords'],
                  ['Variant SKU', 'Required — used to match orders and avoid duplicates'],
                  ['Variant Price / Compare At Price', 'Prices in ₹, GST excluded'],
                  ['Variant Inventory Qty, Variant Grams', 'Stock and packed weight'],
                  ['Image Src, Image Position', 'Every image of a handle (including image-only rows) joins one gallery shared by all variants'],
                  ['Status / Published', 'draft or FALSE makes the product a draft'],
                ].map(([col, desc]) => (
                  <div key={col} className="row-between" style={{ gap: 10, alignItems: 'flex-start' }}>
                    <code style={{ fontSize: 11.5, color: 'var(--brand-600)' }}>{col}</code>
                    <span className="tiny muted" style={{ textAlign: 'right', flex: 1 }}>{desc}</span>
                  </div>
                ))}
              </div>
              <div className="code-block" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
                {COLUMN_NAMES}
              </div>
              <p className="form-note" style={{ marginTop: 10 }}>
                GST is applied from your category defaults. Category is matched by the Marketplace “Type” column, falling
                back to Other.
              </p>
            </div>
          </div>

          {result ? (
            <div className="card">
              <div className="card__head">
                <h3>Import result</h3>
                <span className={`badge ${result.created > 0 ? 'badge--complete' : 'badge--cancelled'}`}>
                  {result.products && result.products !== result.created ? `${result.products} products · ${result.created} variants` : `${result.created} created`} · {result.skipped} skipped
                </span>
              </div>
              <div className="card__body">
                <p className="small" style={{ marginBottom: 10 }}>{result.message}</p>
                {result.errors?.length ? (
                  <div className="result-list">
                    {result.errors.map((err, i) => (
                      <div key={`${err.row}-${i}`} className="result-item result-item--error">
                        <Icon name="alert" size={14} />
                        <span>{err.message}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {result.created > 0 ? (
                  <Link className="btn btn--outline btn--block btn--sm" to="/products" style={{ marginTop: 12 }}>
                    View imported products
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}