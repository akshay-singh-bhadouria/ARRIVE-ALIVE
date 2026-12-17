export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: Object.fromEntries(
        ['base','panel','surface','accent','ink','muted','line','warning','emergency']
          .map(name => [name, 'var(--' + name + ')'])
      )
    }
  }
}
