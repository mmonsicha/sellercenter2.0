<script lang="ts">
	// Slip2go wordmark next to the slip label when Slip2go checks the slip (CCS-2025, 72×23).
	// The PNG has padding around the mark: cropped the way the Figma frame crops it.
</script>

<span class="slip2go-logo" data-testid="slip2go.logo">
	<img src="/images/logos/slip2go-logo.png" alt="Slip2go" />
</span>

<style>
	.slip2go-logo {
		position: relative;
		display: inline-block;
		flex-shrink: 0;
		width: 72px;
		height: 23px;
		overflow: hidden;
	}
	.slip2go-logo img {
		position: absolute;
		left: -7.71%;
		top: -16.67%;
		width: 117.5%;
		height: 134.62%;
		max-width: none;
	}
</style>
