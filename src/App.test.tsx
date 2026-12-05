import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('タイトルを表示する', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: '住所検索' })).toBeInTheDocument()
  })
})
