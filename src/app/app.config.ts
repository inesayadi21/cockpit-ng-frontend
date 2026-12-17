import { ApplicationConfig, provideBrowserGlobalErrorListeners, importProvidersFrom } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import {
  LucideAngularModule,
  Gauge,
  BarChart3,
  Layers,
  LineChart,
  PieChart,
  Circle,
  Flame,
  Target,
  Table,
  FileText,
  ArrowLeft,
  Settings,
  Eye,
  Save,
  CloudUpload,
  GripVertical,
  Download,
  Maximize2,
  TrendingUp,
  Trash2,
  Filter,
  RotateCcw,
  Undo2,
  Redo2,
  RefreshCw, // 👈 ajoute
  Monitor,   // 👈 ajoute
  X,         // 👈 ajoute
  CalendarDays,
  Percent,
  ShoppingCart,
  Stethoscope,
  Users,
  Wallet,
} from 'lucide-angular';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    importProvidersFrom(
      LucideAngularModule.pick({
        Gauge,
        BarChart3,
        Layers,
        LineChart,
        PieChart,
        Circle,
        Flame,
        Target,
        Table,
        FileText,
        ArrowLeft,
        Settings,
        Eye,
        Save,
        CloudUpload,
        GripVertical,
        Download,
        Maximize2,
        TrendingUp,
        Trash2,
        Filter,
        RotateCcw,
        Undo2,
        Redo2,
         RefreshCw, // 👈 ajoute
        Monitor,   // 👈 ajoute
        X,         // 👈 ajoute
        // Icônes proposées pour les indicateurs (KPI)
        CalendarDays,
        Percent,
        ShoppingCart,
        Stethoscope,
        Users,
        Wallet,
      })
    ),
  ],
};