import '@testing-library/jest-dom/vitest';

// jsdom does not implement matchMedia; the app queries reduced-motion support.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

// Keep scroll APIs harmless in jsdom.
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = () => undefined;
}
