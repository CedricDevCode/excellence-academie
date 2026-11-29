import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlignJustify,
  AlignLeft,
  AlignRight,
  Check,
  Globe,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import {
  usePreferences,
  type ColorPreset,
  type ContainerMode,
  type Density,
  type DemoRole,
  type Direction,
  type LayoutMode,
  type Locale,
  type ThemeMode,
} from '../../context/PreferencesContext';

function OptionButton({
  active,
  label,
  onClick,
  children,
  size = 'normal',
  title,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children?: ReactNode;
  size?: 'normal' | 'small';
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 text-xs font-medium transition-all ${
        size === 'small' ? 'p-2' : 'p-3'
      } ${
        active
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground'
      }`}
    >
      {children}
      <span className="leading-none">{label}</span>
    </button>
  );
}

function LayoutPreview({ mode }: { mode: LayoutMode }) {
  const compact = mode === 'sidebar-mini' || mode === 'sidebar-compact';
  const top = mode === 'topnav' || mode === 'topnav-hybrid';
  const floating = mode === 'sidebar-float';
  const hybrid = mode === 'topnav-hybrid';

  return (
    <span className="flex h-10 w-full items-stretch gap-1 overflow-hidden rounded border border-border bg-muted/40 p-1">
      {!top && (
        <span
          className={`rounded-sm bg-sidebar ${compact ? 'w-1.5' : 'w-3'} ${floating ? 'my-1 rounded-md' : ''}`}
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {top && <span className="h-1.5 rounded-sm bg-foreground/25" />}
        {hybrid && <span className="h-1 rounded-sm bg-muted-foreground/30" />}
        <span className="h-1.5 w-2/3 rounded-sm bg-foreground/20" />
        <span className="flex-1 rounded-sm bg-card shadow-sm" />
      </span>
    </span>
  );
}

const COLOR_OPTIONS: Array<{ value: ColorPreset; label: string; swatch: string }> = [
  { value: 'gold', label: 'Or', swatch: 'oklch(70% .15 75)' },
  { value: 'emerald', label: 'Émeraude', swatch: 'oklch(55% .175 160)' },
  { value: 'blue', label: 'Bleu', swatch: 'oklch(55% .19 240)' },
  { value: 'violet', label: 'Violet', swatch: 'oklch(55% .19 280)' },
  { value: 'rose', label: 'Rose', swatch: 'oklch(55% .19 350)' },
  { value: 'orange', label: 'Orange', swatch: 'oklch(55% .19 50)' },
  { value: 'slate', label: 'Ardoise', swatch: 'oklch(55% .02 260)' },
];

const LAYOUT_OPTIONS: Array<{ value: LayoutMode; label: string; description: string }> = [
  { value: 'sidebar', label: 'Sidebar', description: 'Barre latérale complète et en-tête fixe.' },
  { value: 'sidebar-mini', label: 'Mini', description: 'Rail latéral réduit aux icônes.' },
  { value: 'sidebar-compact', label: 'Compact', description: 'Rail intermédiaire plus dense.' },
  { value: 'sidebar-float', label: 'Flottant', description: 'Barre latérale détachée avec coins arrondis.' },
  { value: 'topnav', label: 'Topnav', description: 'Navigation horizontale sans barre latérale.' },
  { value: 'topnav-hybrid', label: 'Hybride', description: 'Navigation horizontale et sous-navigation.' },
];

export default function CustomizePanel() {
  const prefs = usePreferences();

  const setTheme = (value: ThemeMode) => prefs.setTheme(value);
  const setColor = (value: ColorPreset) => prefs.setColor(value);
  const setDensity = (value: Density) => prefs.setDensity(value);
  const setLayout = (value: LayoutMode) => prefs.setLayout(value);
  const setContainer = (value: ContainerMode) => prefs.setContainer(value);
  const setDirection = (value: Direction) => prefs.setDirection(value);
  const setLocale = (value: Locale) => prefs.setLocale(value);
  const setDemoRole = (value: DemoRole) => prefs.setDemoRole(value);

  return (
    <AnimatePresence>
      {prefs.customizeOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[130] bg-black/45"
            onClick={() => prefs.setCustomizeOpen(false)}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            aria-label="Personnaliser le tableau de bord"
            className="fixed inset-y-0 right-0 z-[140] flex w-full max-w-sm flex-col overflow-y-auto border-l border-border bg-popover text-popover-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <div>
                <p className="text-sm font-semibold">Personnaliser</p>
              </div>
              <button
                type="button"
                onClick={() => prefs.setCustomizeOpen(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 px-4 py-5">
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  <Sun className="h-3.5 w-3.5" /> Thème
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <OptionButton active={prefs.theme === 'light'} label="Clair" onClick={() => setTheme('light')}>
                    <Sun className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.theme === 'dark'} label="Sombre" onClick={() => setTheme('dark')}>
                    <Moon className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.theme === 'system'} label="Système" onClick={() => setTheme('system')}>
                    <Monitor className="h-4 w-4" />
                  </OptionButton>
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  <Palette className="h-3.5 w-3.5" /> Couleur
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {COLOR_OPTIONS.map((option) => (
                    <OptionButton
                      key={option.value}
                      active={prefs.color === option.value}
                      label={option.label}
                      onClick={() => setColor(option.value)}
                      size="small"
                    >
                      <span
                        className={`h-5 w-5 rounded-full ${prefs.color === option.value ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}
                        style={{ background: option.swatch }}
                      />
                    </OptionButton>
                  ))}
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Densité</p>
                <div className="grid grid-cols-3 gap-2">
                  <OptionButton active={prefs.density === 'compact'} label="Compact" onClick={() => setDensity('compact')}>
                    <List className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.density === 'comfortable'} label="Confortable" onClick={() => setDensity('comfortable')}>
                    <ListOrdered className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.density === 'spacious'} label="Spacieux" onClick={() => setDensity('spacious')}>
                    <AlignJustify className="h-4 w-4" />
                  </OptionButton>
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Disposition</p>
                <div className="grid grid-cols-2 gap-2">
                  {LAYOUT_OPTIONS.map((option) => (
                    <OptionButton
                      key={option.value}
                      active={prefs.layout === option.value}
                      label={option.label}
                      title={option.description}
                      onClick={() => setLayout(option.value)}
                      size="small"
                    >
                      <LayoutPreview mode={option.value} />
                    </OptionButton>
                  ))}
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Conteneur</p>
                <div className="grid grid-cols-2 gap-2">
                  <OptionButton active={prefs.container === 'fluid'} label="Fluide" onClick={() => setContainer('fluid')}>
                    <Maximize2 className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.container === 'boxed'} label="Boîté" onClick={() => setContainer('boxed')}>
                    <Minimize2 className="h-4 w-4" />
                  </OptionButton>
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Direction</p>
                <div className="grid grid-cols-2 gap-2">
                  <OptionButton active={prefs.direction === 'ltr'} label="LTR" onClick={() => setDirection('ltr')}>
                    <AlignLeft className="h-4 w-4" />
                  </OptionButton>
                  <OptionButton active={prefs.direction === 'rtl'} label="RTL" onClick={() => setDirection('rtl')}>
                    <AlignRight className="h-4 w-4" />
                  </OptionButton>
                </div>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Rôle (démo)</p>
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Démo seulement</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['admin', 'editor', 'viewer', 'moderator'] as DemoRole[]).map((role) => (
                    <OptionButton
                      key={role}
                      active={prefs.demoRole === role}
                      label={role === 'admin' ? 'Admin' : role === 'editor' ? 'Éditeur' : role === 'viewer' ? 'Lecteur' : 'Modérateur'}
                      onClick={() => setDemoRole(role)}
                      size="small"
                    />
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Seul Admin accorde settings.manage. Les autres rôles masquent les contrôles ; ce ne sont pas des règles de sécurité.
                </p>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="space-y-3">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  <Globe className="h-3.5 w-3.5" /> Langue
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <OptionButton active={prefs.locale === 'fr'} label="Français" onClick={() => setLocale('fr')} size="small">🇫🇷</OptionButton>
                  <OptionButton active={prefs.locale === 'en'} label="English" onClick={() => setLocale('en')} size="small">🇬🇧</OptionButton>
                  <OptionButton active={prefs.locale === 'de'} label="Deutsch" onClick={() => setLocale('de')} size="small">🇩🇪</OptionButton>
                </div>
              </div>
            </div>

            <div className="border-t border-border p-4">
              <button
                type="button"
                onClick={prefs.reset}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <RotateCcw className="h-4 w-4" /> Réinitialiser
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
