export type Locale = 'en' | 'fr' | 'ar';

export interface Translations {
  slogan: string;
  tabs: Record<string, string>;
  play: string;
  pause: string;
  stop: string;
  search: string;
  save: string;
  open: string;
  undo: string;
  redo: string;
  add: string;
  delete: string;
  duplicate: string;
  sceneHierarchy: string;
  assetBrowser: string;
  inspector: string;
  transform: string;
  material: string;
  physics: string;
  commandPalette: string;
  noObjectSelected: string;
  console: string;
  profiler: string;
  animation: string;
  dashboardGreeting: string;
  recentProjects: string;
  newProject: string;
  aiDirector: string;
  pluginCenter: string;
}

export const I18N: Record<Locale, Translations> = {
  en: {
    slogan: 'BUILD THE WORLD. SHAPE THE FUTURE.',
    tabs: {
      dashboard: 'Dashboard',
      scene: 'Aether Editor',
      world: 'World Forge',
      shaders: 'Material Lab',
      blueprints: 'Game Logic',
      audio: 'Audio Studio',
      ui: 'HUD Studio',
      ai: 'Aether Core',
      plugins: 'Plugin Center',
      code: 'Rust Core',
      qa: 'Performance Lab',
      publish: 'Publish Center',
    },
    play: 'Play',
    pause: 'Pause',
    stop: 'Stop',
    search: 'Search...',
    save: 'Save',
    open: 'Open',
    undo: 'Undo',
    redo: 'Redo',
    add: 'Add',
    delete: 'Delete',
    duplicate: 'Duplicate',
    sceneHierarchy: 'Scene Hierarchy',
    assetBrowser: 'Asset Browser',
    inspector: 'Inspector',
    transform: 'Transform',
    material: 'PBR Material',
    physics: 'Rigid Body Physics',
    commandPalette: 'Run command, spawn object, switch studio...',
    noObjectSelected: 'No Object Selected',
    console: 'Console',
    profiler: 'Profiler',
    animation: 'Animation Timeline',
    dashboardGreeting: 'AETHER FORGE 1.0',
    recentProjects: 'Recent Projects',
    newProject: 'New Project',
    aiDirector: 'Aether Core Director',
    pluginCenter: 'Plugin Center',
  },
  fr: {
    slogan: 'BÂTISSEZ LE MONDE. FAÇONNEZ LE FUTUR.',
    tabs: {
      dashboard: 'Tableau',
      scene: 'Éditeur',
      world: 'Monde',
      shaders: 'Matériaux',
      blueprints: 'Logique',
      audio: 'Audio',
      ui: 'Interface',
      ai: 'Aether Core',
      plugins: 'Extensions',
      code: 'Code Rust',
      qa: 'Qualité & Perf',
      publish: 'Publication',
    },
    play: 'Lire',
    pause: 'Pause',
    stop: 'Arrêter',
    search: 'Rechercher...',
    save: 'Enregistrer',
    open: 'Ouvrir',
    undo: 'Annuler',
    redo: 'Rétablir',
    add: 'Ajouter',
    delete: 'Supprimer',
    duplicate: 'Dupliquer',
    sceneHierarchy: 'Hiérarchie',
    assetBrowser: 'Ressources',
    inspector: 'Inspecteur',
    transform: 'Transformation',
    material: 'Matériau PBR',
    physics: 'Physique rigide',
    commandPalette: 'Exécuter une commande, créer un objet...',
    noObjectSelected: 'Aucun objet sélectionné',
    console: 'Console',
    profiler: 'Profileur',
    animation: 'Timeline',
    dashboardGreeting: 'AETHER FORGE 1.0',
    recentProjects: 'Projets récents',
    newProject: 'Nouveau projet',
    aiDirector: 'Directeur Aether Core',
    pluginCenter: 'Centre des extensions',
  },
  ar: {
    slogan: 'اصنع العالم. شكّل المستقبل.',
    tabs: {
      dashboard: 'لوحة التحكم',
      scene: 'محرر Aether',
      world: 'World Forge',
      shaders: 'مختبر الخامات',
      blueprints: 'منطق اللعبة',
      audio: 'استوديو الصوت',
      ui: 'استوديو الواجهة',
      ai: 'Aether Core',
      plugins: 'مركز الإضافات',
      code: 'نواة Rust',
      qa: 'مختبر الأداء',
      publish: 'مركز النشر',
    },
    play: 'تشغيل',
    pause: 'إيقاف مؤقت',
    stop: 'إيقاف',
    search: 'بحث...',
    save: 'حفظ',
    open: 'فتح',
    undo: 'تراجع',
    redo: 'إعادة',
    add: 'إضافة',
    delete: 'حذف',
    duplicate: 'نسخ',
    sceneHierarchy: 'هرم المشهد',
    assetBrowser: 'مكتبة الأصول',
    inspector: 'الخصائص',
    transform: 'التحويل',
    material: 'خامة PBR',
    physics: 'الفيزياء',
    commandPalette: 'نفذ أمراً أو أنشئ عنصراً أو بدّل الاستوديو...',
    noObjectSelected: 'لم يتم تحديد عنصر',
    console: 'وحدة التحكم',
    profiler: 'الأداء',
    animation: 'الخط الزمني',
    dashboardGreeting: 'AETHER FORGE 1.0',
    recentProjects: 'المشاريع الحديثة',
    newProject: 'مشروع جديد',
    aiDirector: 'الوكيل المركزي Aether Core',
    pluginCenter: 'مركز الإضافات',
  },
};
