<script lang="ts">
	import AlertTriangle from '@lucide/svelte/icons/triangle-alert';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';

	let {
		error,
		onRetry,
		disabled = false,
	}: { error: string; onRetry: () => void; disabled?: boolean } = $props();
</script>

<div class="flex items-start gap-3" role="alert">
	<div
		class="flex h-7 w-7 shrink-0 items-center justify-center border border-accent-red/30 bg-accent-red/10"
	>
		<AlertTriangle class="h-3.5 w-3.5 text-accent-red" />
	</div>
	<div class="min-w-0 flex-1">
		<p class="machine-text mb-1 text-accent-red/70 text-[9px]">KOZMO · NO ANSWER</p>
		<div class="border border-accent-red/30 bg-accent-red/5 px-3 py-2">
			<p class="text-xs text-text-primary">Kozmo couldn't answer this question.</p>
			<p class="machine-text mt-1 break-words text-[10px] text-text-muted">{error}</p>
			<button
				onclick={onRetry}
				{disabled}
				class="machine-text mt-2 flex cursor-pointer items-center gap-1.5 border border-accent-red/30 bg-accent-red/10 px-2 py-1 text-[10px] uppercase tracking-wider text-accent-red transition-colors hover:bg-accent-red/20 disabled:cursor-not-allowed disabled:opacity-30"
			>
				<RotateCcw class="h-3 w-3" />
				Try again
			</button>
		</div>
	</div>
</div>
