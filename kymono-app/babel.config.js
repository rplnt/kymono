// Used by both webpack (babel-loader) and jest (babel-jest).
export default (api) => {
  const isTest = api.env('test')

  return {
    presets: [
      [
        '@babel/preset-env',
        {
          // Tests run in Node. The bundle targets the browserslist "defaults" set
          // (current browsers, nothing dead); without a target every modern syntax
          // feature would be compiled down to ES5.
          targets: isTest ? { node: 'current' } : 'defaults',
          bugfixes: true,
        },
      ],
      ['@babel/preset-react', { runtime: 'automatic' }],
      '@babel/preset-typescript',
    ],
  }
}
