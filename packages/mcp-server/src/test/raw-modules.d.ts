// ABOUTME: Declares Vite raw imports used exclusively by Worker test files.
// ABOUTME: Keeps the Worker typecheck free of Node.js filesystem types.
declare module '*.toml?raw' {
  const contents: string
  export default contents
}
