import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LauncherAgentControl } from './controls/LauncherAgentControl'

// Launcher controls use the shared tooltip. A native `title` would be drawn by the host
// (GTK on Linux) and look nothing like the tooltips beside it.
describe('launcher control tooltips', () => {
	it('gives the agent, model and reasoning effort pickers no title attribute', () => {
		render(
			<LauncherAgentControl
				agent="claude"
				provider="anthropic"
				model="opus"
				effort="high"
				options={[
					{
						agent: 'claude',
						agentLabel: 'Claude Code',
						provider: 'anthropic',
						models: [
							{
								value: 'opus',
								label: 'Opus',
								effortLevels: ['low', 'medium', 'high'],
								defaultEffort: 'high',
							},
						],
					},
				]}
				fastMode={false}
				fastModeSupported={false}
				onSelectAgentSettings={() => {}}
				onFastModeChange={() => {}}
				onBlur={() => {}}
			/>,
		)

		for (const name of ['Agent', 'Model', 'Reasoning effort']) {
			expect(screen.getByRole('button', { name }).getAttribute('title')).toBeNull()
		}
	})
})
