import './styles/main.css';
import { PerformanceManager } from './core/PerformanceManager';
import { ExperienceApp } from './ExperienceApp';
import { FallbackExperience } from './ui/FallbackExperience';

async function bootstrap(): Promise<void> {
  const canvasHost = document.getElementById('canvas-host');
  const fallbackRoot = document.getElementById('fallback-root');

  if (!canvasHost || !fallbackRoot) return;

  if (!PerformanceManager.isWebGLAvailable()) {
    const fallback = new FallbackExperience(fallbackRoot);
    fallback.mount();
    return;
  }

  try {
    const app = new ExperienceApp(canvasHost);
    await app.init();

    // Cleanly dispose resources on unload
    window.addEventListener('beforeunload', () => app.dispose(), { once: true });
  } catch (err) {
    console.warn('[Bootstrap] Switching to graceful winter fallback:', err);
    const fallback = new FallbackExperience(fallbackRoot);
    fallback.mount();
  }
}

void bootstrap();
