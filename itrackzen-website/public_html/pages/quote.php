<?php
$m = page_meta('quote');
set_breadcrumbs([['Request a Quote', '/request-quote']]);
layout_start(['title' => $m['title'], 'description' => $m['description'], 'keywords' => $m['keywords'], 'path' => '/request-quote']);
page_hero($m['h1'], 'Tell us about your company, vehicles and countries and our team will prepare a proposal. This is a quotation request only: it does not create an account or activate a subscription.', 'Get started', art_frame(art_phone()), 'kenya-overland-truck');
?>
<section class="section"><div class="container form-layout">
  <div class="form-card reveal" id="form"><h2>Quote request</h2><p class="muted">Your request goes to our sales team. Company name is required: ITrackZen is a business service.</p><?php render_form('quote'); ?></div>
  <aside class="side reveal">
    <div class="card"><h3>What happens next</h3><ol class="num-list"><li>We review your fleet, devices and countries.</li><li>We confirm hardware compatibility and how supply and installation can be arranged where you operate.</li><li>You receive a written quote with approved pricing.</li><li>Once you accept, our authorised team configures your devices, provisions your company account and activates the service.</li></ol></div>
    <div class="card"><h3>Want to explore first?</h3><p>Try the sample demo on our tracking platform. No quote needed. The demo is not a customer account and nothing in it can be bought or activated.</p><a class="btn btn-outline btn-block" href="<?= e(platform_url('demo')) ?>" target="_blank" rel="noopener">Try the demo</a>
    </div>
    <div class="card"><h3>Business service</h3><p><?= e(b2b('statement')) ?></p></div>
    <div class="card"><h3>Already a customer?</h3><a class="btn btn-outline btn-block" href="<?= e(platform_url('login')) ?>" rel="noopener"><?= icon('login') ?>Client Login</a></div>
  </aside>
</div></section>
<?php layout_end();
