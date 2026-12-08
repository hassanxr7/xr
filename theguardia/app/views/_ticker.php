<?php defined('APP') || exit; /* Breaking bar as a moving ticker (the bar itself is printed by the layout). */ ?>
<style>
.breaking-inner{align-items:center;overflow:hidden;position:relative}
.breaking-inner strong{position:relative;z-index:2;box-shadow:14px 0 0 var(--red,#d7261e)}
.breaking-list{flex-direction:row;flex:none;gap:0;white-space:nowrap;padding-left:100%;animation:tg-ticker 38s linear infinite;will-change:transform}
.breaking-list a{display:inline-block}
.breaking-list a+a::before{content:"\2022";margin:0 1.4rem;opacity:.75}
.breaking-inner:hover .breaking-list,.breaking-inner:focus-within .breaking-list{animation-play-state:paused}
@keyframes tg-ticker{from{transform:translateX(0)}to{transform:translateX(-100%)}}
@media (prefers-reduced-motion:reduce){.breaking-list{animation:none;padding-left:0;flex-direction:column;white-space:normal}}
</style>
