import {
  getNextSidebarOrder,
  parseFieldList,
  registerFeatureRouteAction,
  registerSidebarNavItemAction,
  syncFeaturesAction,
  toFieldLabel,
  toTitleLabel,
  validateFieldList,
  validateModuleName,
} from './plop-helpers/actions.js';

const SIDEBAR_ICON_CHOICES = [
  'package',
  'users',
  'file-text',
  'receipt',
  'bar-chart',
  'message-square',
  'settings',
  'folder',
  'check-square',
];

export default function (plop) {
  plop.setHelper('parseFields', (rawFields) => parseFieldList(rawFields));
  plop.setHelper('fieldLabel', (fieldName) => toFieldLabel(fieldName));
  plop.setHelper('isIdField', (fieldName) => fieldName === 'id');
  plop.setActionType('syncFrontendFeatures', syncFeaturesAction);
  plop.setActionType('registerFeatureRoute', registerFeatureRouteAction);
  plop.setActionType('registerSidebarNavItem', registerSidebarNavItemAction);

  plop.setGenerator('module', {
    description: 'Buat fitur baru Artha lengkap dengan route dan urutan menu sidebar',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Nama modul baru (misal: products, contacts, user-profile):',
        validate: validateModuleName,
      },
      {
        type: 'input',
        name: 'fields',
        message: 'Daftar field data (pisah koma, contoh: id, name, price):',
        default: 'id, name',
        validate: validateFieldList,
      },
      {
        type: 'input',
        name: 'label',
        message: 'Label menu sidebar & judul halaman:',
        default: (answers) => toTitleLabel(answers.name),
      },
      {
        type: 'confirm',
        name: 'showInSidebar',
        message: 'Tampilkan modul ini di menu sidebar?',
        default: true,
      },
      {
        type: 'input',
        name: 'order',
        message: 'Urutan menu di sidebar (angka kecil tampil paling atas):',
        default: () => String(getNextSidebarOrder()),
        validate: (value) => {
          const parsed = Number(value);
          return Number.isInteger(parsed) ? true : 'Masukkan angka bulat.';
        },
      },
      {
        type: 'list',
        name: 'icon',
        message: 'Pilih icon Lucide untuk menu sidebar:',
        choices: SIDEBAR_ICON_CHOICES,
        default: 'folder',
      },
    ],
    actions: [
      {
        type: 'syncFrontendFeatures',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/types/schema.ts',
        templateFile: 'plop-templates/module/types/schema.ts.hbs',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/api/get{{pascalCase name}}.ts',
        templateFile: 'plop-templates/module/api/get.ts.hbs',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/hooks/use{{pascalCase name}}.ts',
        templateFile: 'plop-templates/module/hooks/use.ts.hbs',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/components/{{dashCase name}}-list.tsx',
        templateFile: 'plop-templates/module/components/list.tsx.hbs',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/pages/{{dashCase name}}.page.tsx',
        templateFile: 'plop-templates/module/pages/page.tsx.hbs',
      },
      {
        type: 'add',
        path: 'src/features/{{dashCase name}}/index.ts',
        templateFile: 'plop-templates/module/index.ts.hbs',
      },
      {
        type: 'registerFeatureRoute',
        path: 'src/routes/index.tsx',
      },
      {
        type: 'registerSidebarNavItem',
        path: 'src/config/navigation.ts',
      },
    ],
  });
}
