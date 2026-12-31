/** كتالوج التصاميم الاثني عشر المحروسة. البصمة تُحسب من الملفات والمقاطع هنا. */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DESIGN_GUARD_MSG =
  'تغيّر تصميم معتمد أو حُذف أو أُعيدت تسميته. إن كان التغيير مقصودًا فحدّث tests/fixtures/cert-designs.sha256.json في طلب الدمج نفسه.';

export function designFiles(spec) {
  if (spec.id !== 'thameen-job') return spec.files.slice();
  const fonts = readdirSync(path.join(root, 'assets/thameen-job/fonts'))
    .filter((f) => f.endsWith('.woff2'))
    .sort()
    .map((f) => 'assets/thameen-job/fonts/' + f);
  return [...spec.files, ...fonts];
}

export const CERT_DESIGNS = [
  {
    id: 'cert',
    title: 'شهادة شكر وتقدير',
    files: ['assets/cert-bg.jpg'],
    slices: [
      ['<section class="view wrap icv" id="v-cert"', '<section class="view wrap icv" id="v-pptx"'],
      ['const CERT_SZ={min:36,max:120,step:3};', '/* ===== clip export']
    ]
  },
  {
    id: 'condo',
    title: 'تعزية',
    files: ['assets/condo-bg.jpg'],
    slices: [
      ['<section class="view wrap icv" id="v-condo"', '<section class="view wrap icv" id="v-welcome-back"'],
      ['/* condolence template */', 'const WELCOME=(()=>{']
    ]
  },
  {
    id: 'welcome-back',
    title: 'عودًا حميدًا للموظف',
    files: ['assets/welcome-back-base.png'],
    slices: [
      ['<section class="view wrap icv" id="v-welcome-back"', '<section class="view wrap icv" id="v-new-staff"'],
      ['const WELCOME=(()=>{', '/* ===== قالبا «ترحيب موظف»']
    ]
  },
  {
    id: 'new-staff',
    title: 'ترحيب موظف ( عرضي )',
    files: ['assets/new-staff-base.png'],
    slices: [
      ['<section class="view wrap icv" id="v-new-staff"', '<section class="view wrap icv" id="v-new-staff-v"'],
      ['/* ===== قالبا «ترحيب موظف»', 'window.NEWSTAFF=NEWSTAFF;window.NEWSTAFFV=NEWSTAFFV;']
    ]
  },
  {
    id: 'new-staff-v',
    title: 'ترحيب موظف ( طولي )',
    files: ['assets/new-staff-v-base.png'],
    slices: [
      ['<section class="view wrap icv" id="v-new-staff-v"', '<section class="view wrap icv" id="v-newborn"'],
      ['/* ===== قالبا «ترحيب موظف»', 'window.NEWSTAFF=NEWSTAFF;window.NEWSTAFFV=NEWSTAFFV;']
    ]
  },
  {
    id: 'newborn',
    title: 'تهنئة مولود',
    files: ['assets/newborn-base.png', 'assets/newborn-female.jpg'],
    slices: [
      ['<section class="view wrap icv" id="v-newborn"', '<section class="view wrap icv" id="v-prof-cert"'],
      ['/* ===== قالب تهنئة مولود / مولودة', 'window.NEWBORN=NEWBORN;']
    ]
  },
  {
    id: 'prof-cert',
    title: 'الحصول على شهادة مهنية',
    files: ['assets/cert-frame.png', 'assets/cert-logo-white.png', 'assets/cert-footer.png'],
    slices: [
      ['<section class="view wrap icv" id="v-prof-cert"', '<section class="view wrap icv" id="v-wa-dp"'],
      ['/* ===== الحصول على شهادة مهنية', 'window.PROFCERT=PROFCERT;']
    ]
  },
  {
    id: 'endcard',
    title: 'كليشة الختام',
    files: ['assets/cliche-h.png', 'assets/cliche-v.png', 'assets/bumper-1.mp4', 'assets/bumper-2.mp4'],
    slices: [
      ['<section class="view wrap ecv" id="v-endcard"', '<section class="view wrap icv mlv" id="v-mlib"'],
      ['const SOCIAL=(()=>{', '/* ===== ZadTextFX:']
    ]
  },
  {
    id: 'qr',
    title: 'حركة الباركود',
    files: ['assets/qr-default.jpg'],
    slices: [
      ['<section class="view wrap icv qrv" id="v-qr"', '<section class="view wrap icv" id="v-cert"'],
      ['/* ===== QR code motion ===== */', '/* ===== logo usage guide ===== */']
    ]
  },
  {
    id: 'wa-dp',
    title: 'صورة عرض واتس اب',
    files: [],
    slices: [
      ['<section class="view wrap icv" id="v-wa-dp"', '<section class="view wrap" id="v-monthly"'],
      ['/* ===== صورة عرض واتس اب (قسم الإعلام) =====', 'window.WADP=WADP;']
    ]
  },
  {
    id: 'monthly',
    title: 'الزاد في شهر',
    files: [
      'assets/monthly/monthly-core.js',
      'assets/monthly/monthly-render.js',
      'assets/monthly/monthly-editor.js',
      'assets/monthly/monthly-editor.css'
    ],
    slices: [
      ['<section class="view wrap" id="v-monthly"', '<section class="view wrap icv" id="v-thameen-job"']
    ]
  },
  {
    id: 'thameen-job',
    title: 'قالب إعلان وظيفي',
    files: [
      'assets/thameen-job/base.png',
      'assets/thameen-job/reference.png',
      'assets/thameen-job/thameen-job-core.js',
      'assets/thameen-job/thameen-job-render.js',
      'assets/thameen-job/thameen-job-editor.js',
      'assets/thameen-job/thameen-job-editor.css',
      'assets/thameen-job/fonts.css',
      'assets/thameen-job/qrcode-generator.js'
    ],
    slices: [
      ['<section class="view wrap icv" id="v-thameen-job"', '</section>']
    ]
  }
];
