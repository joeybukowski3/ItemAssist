/* Services, quote and thank-you pages: reads the handoff from decodemyitem.com and sets up the pay buttons.
   Only the listed query parameters are read, each against a strict pattern. Every other parameter (a serial number
   included) is dropped and removed from the address bar, so it is never shown, stored or sent anywhere. */
(function (root) {
  "use strict";

  // Stripe Payment Links, one per service. Leave a value empty to hide that pay button; only https://buy.stripe.com/ links are used.
  var IA_STRIPE_AGE_VERIFICATION = "";
  var IA_STRIPE_LKQ_PRICING = "";
  var IA_STRIPE_FULL_CLAIM_REPORT = "";
  var IA_STRIPE_LKQ_BUNDLE = "";

  var STRIPE_PATTERN = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/;

  var SERVICES = {
    age_verification: { name: "Age verification", price: 25, link: IA_STRIPE_AGE_VERIFICATION },
    lkq_pricing: { name: "LKQ and market pricing", price: 35, link: IA_STRIPE_LKQ_PRICING },
    full_claim_report: { name: "Full claim report", price: 49, link: IA_STRIPE_FULL_CLAIM_REPORT },
    lkq_bundle: { name: "LKQ bundle", price: 149, link: IA_STRIPE_LKQ_BUNDLE },
    age_verification_10: { name: "Age verification, up to 10 items", price: 75, link: "" },
    professional: { name: "Professional quote", price: 0, link: "" }
  };

  var RESULT_STATUSES = ["complete_success", "resolved", "ambiguous", "incomplete", "no_match", "found", "several_years"];
  var TOKEN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
  var TEXT = /^[A-Za-z0-9][A-Za-z0-9 .&'\/+()_-]{0,59}$/;
  var RESULT_ID = /^[A-Za-z0-9][A-Za-z0-9-]{5,63}$/;
  var CAMPAIGN = /^[A-Za-z0-9][A-Za-z0-9._\-+ ]{0,39}$/;

  // Each accepted parameter and its check. Anything not listed here is never read.
  var PARAMS = {
    service: function (v) { return Object.prototype.hasOwnProperty.call(SERVICES, v) ? v : ""; },
    brand: function (v) { return TEXT.test(v) ? v : ""; },
    model: function (v) { return TEXT.test(v) ? v : ""; },
    category: function (v) { return TEXT.test(v) ? v : ""; },
    result_id: function (v) { return RESULT_ID.test(v) ? v : ""; },
    result_status: function (v) { return RESULT_STATUSES.indexOf(v) !== -1 ? v : ""; },
    placement: function (v) { return TOKEN.test(v) ? v : ""; },
    source: function (v) { return TOKEN.test(v) ? v : ""; },
    // Campaign tags the contact form already understands (consultation.js).
    utm_source: function (v) { return CAMPAIGN.test(v) ? v : ""; },
    utm_medium: function (v) { return CAMPAIGN.test(v) ? v : ""; },
    utm_campaign: function (v) { return CAMPAIGN.test(v) ? v : ""; },
    ref: function (v) { return CAMPAIGN.test(v) ? v : ""; }
  };

  /** Reads only the accepted parameters from a query string. Values that fail their check are dropped. */
  function readHandoff(search) {
    var params = new URLSearchParams(search || "");
    var out = {};
    Object.keys(PARAMS).forEach(function (key) {
      var raw = String(params.get(key) || "").replace(/\s+/g, " ").trim();
      if (!raw || raw.indexOf("@") !== -1 || /:\/\//.test(raw)) return;
      var value = PARAMS[key](raw);
      if (value) out[key] = value;
    });
    return out;
  }

  /** The query string to keep in the address bar: the accepted values only, in a fixed order. */
  function cleanSearch(handoff) {
    var params = new URLSearchParams();
    Object.keys(PARAMS).forEach(function (key) { if (handoff[key]) params.set(key, handoff[key]); });
    var text = params.toString();
    return text ? "?" + text : "";
  }

  function stripeLink(service) {
    var entry = SERVICES[service];
    return entry && STRIPE_PATTERN.test(entry.link) ? entry.link : "";
  }

  /** A Stripe Payment Link with a client_reference_id that names the placement and result, never the item itself. */
  function payUrl(service, handoff) {
    var link = stripeLink(service);
    if (!link) return "";
    var ref = [handoff.placement, handoff.result_id].filter(Boolean).join("__").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 200);
    return ref ? link + "?client_reference_id=" + encodeURIComponent(ref) : link;
  }

  /** "Goodman air conditioner (GSX140361)" from the handoff, or "". */
  function itemLabel(handoff) {
    var words = [handoff.brand, handoff.category].filter(Boolean).join(" ");
    if (handoff.model) words = words ? words + " (" + handoff.model + ")" : handoff.model;
    return words;
  }

  function setUpServicesPage(doc, handoff) {
    var cards = doc.querySelectorAll("[data-service]");
    Array.prototype.forEach.call(cards, function (card) {
      var service = card.getAttribute("data-service");
      if (handoff.service && (handoff.service === service || (handoff.service === "age_verification_10" && service === "age_verification"))) {
        card.classList.add("is-selected");
      }
    });
    var pays = doc.querySelectorAll("[data-pay-service]");
    Array.prototype.forEach.call(pays, function (button) {
      var url = payUrl(button.getAttribute("data-pay-service"), handoff);
      var soon = button.parentNode && button.parentNode.querySelector("[data-pay-soon]");
      if (url) {
        button.href = url;
        button.hidden = false;
        if (soon) soon.hidden = true;
      } else {
        button.hidden = true;
        if (soon) soon.hidden = false;
      }
    });
    // Links to the request form carry the same accepted values on, with the form's own service choice.
    var links = doc.querySelectorAll("a[data-keep-handoff]");
    Array.prototype.forEach.call(links, function (link) {
      var target = link.getAttribute("href").split("?");
      var service = new URLSearchParams(target[1] || "").get("service");
      var carried = Object.assign({}, handoff, service ? { service: service } : {});
      link.setAttribute("href", target[0] + cleanSearch(carried));
    });
    var label = itemLabel(handoff);
    var context = doc.getElementById("svc-context");
    if (context && label) {
      context.textContent = "For your " + label + ". Pick the service that fits; you'll send the serial number after checkout, never in a link.";
      context.hidden = false;
    }
  }

  function setUpQuotePage(doc, handoff, storage) {
    var select = doc.getElementById("consult-reason");
    if (select) select.value = handoff.service === "age_verification_10" ? "multi_item_age" : "professional_quote";
    var count = doc.getElementById("consult-count");
    if (count && handoff.service === "age_verification_10") count.value = "1-10";
    var description = doc.getElementById("consult-description");
    var label = itemLabel(handoff);
    if (description && label && !description.value) description.value = "Item: " + label + ".";
    // Attribution for consultation.js, which reads this key when the address has no campaign tags of its own.
    var hasTags = ["utm_source", "utm_medium", "utm_campaign", "ref"].some(function (key) { return handoff[key]; });
    if (!hasTags && handoff.source && storage) {
      var tags = { ref: handoff.source };
      if (handoff.placement) tags.utm_campaign = handoff.placement;
      if (handoff.service) tags.utm_medium = handoff.service;
      try { storage.setItem("ia_marketing_source", JSON.stringify(tags)); } catch (e) { /* storage blocked: no attribution */ }
    }
  }

  function setUpThankYouPage(doc, handoff) {
    var entry = SERVICES[handoff.service];
    var name = doc.getElementById("ty-service");
    if (name && entry) {
      name.textContent = entry.name;
      name.parentNode.hidden = false;
    }
  }

  function init(win) {
    var doc = win.document;
    var handoff = readHandoff(win.location.search);
    var clean = cleanSearch(handoff);
    if (clean !== win.location.search && win.history && typeof win.history.replaceState === "function") {
      try { win.history.replaceState(null, "", win.location.pathname + clean + win.location.hash); } catch (e) { /* keep the address as it is */ }
    }
    var page = doc.body && doc.body.getAttribute("data-ia-page");
    var storage = null;
    try { storage = win.sessionStorage; } catch (e) { storage = null; }
    if (page === "services") setUpServicesPage(doc, handoff);
    if (page === "quote") setUpQuotePage(doc, handoff, storage);
    if (page === "thank-you") setUpThankYouPage(doc, handoff);
  }

  var api = { SERVICES: SERVICES, readHandoff: readHandoff, cleanSearch: cleanSearch, payUrl: payUrl, itemLabel: itemLabel, stripeLink: stripeLink };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.IAServices = api;
    init(root);
  }
})(typeof window !== "undefined" ? window : this);
