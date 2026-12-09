"""Mobile layout audit for the StaffSync workspace.

Logs in as each demo role at a phone viewport, opens every page in that
role's sidebar menu, and records:
  * document scrollWidth vs window.innerWidth (page-level sideways scroll)
  * elements that stick out past the right edge of the screen
  * tap targets smaller than 28px
  * text or boxes clipped by an overflow:hidden ancestor
Screenshots go to docs/mobile-review/<tag>/<role>/<page>.png
Results go to docs/mobile-review/<tag>-report.json

Usage: python docs/mobile-review/mobile_audit.py --tag before [--width 390 --height 844]
"""

import argparse
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

ACCOUNTS = {
    "admin": ("admin@ems.com", "Admin@123"),
    "hr": ("hr@ems.com", "Hr@123456"),
    "manager": ("manager@ems.com", "Manager@123"),
    "employee": ("ali@ems.com", "Employee@123"),
}

PROBE = r"""
() => {
  const iw = window.innerWidth;
  const doc = document.documentElement;
  const scrollable = (el) => {
    let n = el.parentElement;
    while (n && n !== document.body) {
      const s = getComputedStyle(n);
      if (["auto", "scroll"].includes(s.overflowX) || ["auto", "scroll"].includes(s.overflow)) return "scroll";
      if (s.overflowX === "hidden" && n.scrollWidth > n.clientWidth + 1) return "clip";
      n = n.parentElement;
    }
    return "";
  };
  const path = (el) => {
    const bits = [];
    let n = el;
    for (let i = 0; i < 3 && n && n.nodeType === 1; i++) {
      bits.unshift(n.tagName.toLowerCase() + (n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\s+/).slice(0, 3).join(".") : ""));
      n = n.parentElement;
    }
    return bits.join(" > ");
  };
  const out = [];
  const clipped = [];
  document.querySelectorAll("body *").forEach((el) => {
    // Clipped by an overflow:hidden ancestor (content wider than its card).
    if (el.children.length === 0 && (el.innerText || "").trim()) {
      let n = el.parentElement;
      while (n && n !== document.body) {
        const s = getComputedStyle(n);
        if (s.overflowX === "hidden" && n.scrollWidth > n.clientWidth + 1) {
          const nr = n.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          if (er.right > nr.right + 1 && er.left < nr.right) {
            clipped.push({ sel: path(el), card: path(n).split(" > ").pop(), right: Math.round(er.right), cardRight: Math.round(nr.right), text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 50) });
          }
          break;
        }
        n = n.parentElement;
      }
    }
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    if (el.closest(".sidebar") && !el.closest(".sidebar.open") ) {
      // Off-canvas drawer is expected to sit outside the viewport.
      if (getComputedStyle(el.closest(".sidebar")).transform !== "none") return;
    }
    if (r.right > iw + 1.5) {
      const kind = scrollable(el);
      out.push({
        kind: kind || "overflow",
        sel: path(el),
        right: Math.round(r.right),
        width: Math.round(r.width),
        text: (el.innerText || el.value || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 60),
      });
    }
  });
  // Biggest offenders only, one per element path.
  const seen = new Set();
  const overflow = out
    .filter((o) => !seen.has(o.sel) && seen.add(o.sel))
    .sort((a, b) => b.right - a.right)
    .slice(0, 12);

  const tiny = [];
  document.querySelectorAll("button, a.btn, input, select, textarea, [role=button]").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    if (getComputedStyle(el).visibility === "hidden") return;
    if (r.height < 32 || r.width < 24) {
      tiny.push({ sel: path(el), w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || el.getAttribute("aria-label") || el.value || "").replace(/\s+/g, " ").trim().slice(0, 40) });
    }
  });

  const content = document.querySelector(".content");
  // Content wider than one table card, but hidden inside a scroll pane.
  const atEdge = [];
  if (content) {
    const cr = content.getBoundingClientRect();
    document.querySelectorAll(".content *").forEach((el) => {
      if (el.children.length) return;
      const t = (el.innerText || "").trim();
      if (!t) return;
      const r = el.getBoundingClientRect();
      if (r.width < 1) return;
      if (r.right > cr.right - 2 && !scrollable(el)) {
        atEdge.push({ sel: path(el), right: Math.round(r.right), contentRight: Math.round(cr.right), text: t.replace(/\s+/g, " ").slice(0, 50) });
      }
    });
  }

  return {
    contentScrollWidth: content ? content.scrollWidth : null,
    contentClientWidth: content ? content.clientWidth : null,
    atEdge: atEdge.slice(0, 10),
    innerWidth: iw,
    scrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    overflow,
    clipped: clipped.slice(0, 10),
    topbar: (() => { const t = document.querySelector(".topbar"); if (!t) return null; const r = t.getBoundingClientRect(); const b = document.querySelector(".topbar-menu"); const bb = b ? b.getBoundingClientRect() : null; return { left: Math.round(r.left), right: Math.round(r.right), menu: bb ? [Math.round(bb.left), Math.round(bb.top), Math.round(bb.width)] : null, cta: !!document.querySelector(".btn-cta"), ctaVisible: (() => { const c = document.querySelector(".btn-cta"); if (!c) return false; const cr = c.getBoundingClientRect(); return cr.right <= window.innerWidth + 1 && cr.width > 1; })() }; })(),
    tiny: tiny.slice(0, 10),
    tinyCount: tiny.length,
    tables: document.querySelectorAll("table").length,
    tableWraps: [...document.querySelectorAll(".table-wrap")].map((w) => ({ scroll: w.scrollWidth, client: w.clientWidth, overflowX: getComputedStyle(w).overflowX })),
    modal: (() => { const m = document.querySelector(".modal"); if (!m) return null; const r = m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), iw, ih: window.innerHeight, scrollH: m.scrollHeight, clientH: m.clientHeight }; })(),
    pageHeight: doc.scrollHeight,
    title: document.title,
  };
}
"""

REVERT_CSS = """
.stat-grid { grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)) !important; gap: 14px !important; }
.stat { padding: 16px 17px !important; border-radius: 16px !important; }
.stat-num, .stat-value { font-size: 27px !important; }
.stat-label { font-size: 11.5px !important; }
.wh-summary { flex-wrap: nowrap !important; gap: 12px !important; }
.wh-summary > div { flex: 0 1 auto !important; }
.modal-overlay { padding: 20px !important; }
.modal, .modal-card { max-height: 90vh !important; }
.modal-head { padding: 17px 20px !important; }
.modal-body { padding: 20px !important; }
.member-picker { max-height: 220px !important; }
.chip .icon-btn { width: 18px !important; height: 18px !important; min-height: 18px !important; }
"""

MENU = r"""() => [...document.querySelectorAll(".sidebar .nav-list a")].map(a => ({ href: a.getAttribute("href"), label: a.textContent.replace(/\s+/g, " ").trim() }))"""


def slug(path):
    p = path[4:] if path.startswith("/app") else path
    p = p.strip("/").replace("/", "-")
    return p or "dashboard"


def login(page, email, password):
    page.goto(BASE + "/login", wait_until="domcontentloaded")
    page.wait_for_selector("#login-email")
    page.fill("#login-email", email)
    page.fill("#login-password", password)
    page.eval_on_selector("form[aria-label='Sign in']", "f => f.requestSubmit()")
    page.wait_for_url(re.compile(r".*/app/?.*"), timeout=20000)
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(400)


def dismiss_tour(page):
    btn = page.query_selector(".tour-skip")
    if btn:
        btn.evaluate("b => b.click()")
        page.wait_for_timeout(200)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="before")
    ap.add_argument("--width", type=int, default=390)
    ap.add_argument("--height", type=int, default=844)
    ap.add_argument("--roles", default="admin,hr,manager,employee")
    ap.add_argument("--only", default="")
    ap.add_argument("--revert", action="store_true", help="inject the old phone rules, to re-shoot the before state")
    args = ap.parse_args()

    outdir = os.path.join(ROOT, "docs", "mobile-review", f"{args.tag}-{args.width}")
    os.makedirs(outdir, exist_ok=True)
    report = {"viewport": [args.width, args.height], "tag": args.tag, "roles": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for role in args.roles.split(","):
            email, pw = ACCOUNTS[role]
            ctx = browser.new_context(viewport={"width": args.width, "height": args.height}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            login(page, email, pw)
            dismiss_tour(page)
            roleshots = os.path.join(outdir, role)
            os.makedirs(roleshots, exist_ok=True)

            entries = page.evaluate(MENU)
            if args.only:
                keep = set(args.only.split(","))
                entries = [e for e in entries if e["label"] in keep]
            pages = {}
            for e in entries:
                href = e["href"]
                page.goto(BASE + href, wait_until="domcontentloaded")
                try:
                    page.wait_for_load_state("networkidle", timeout=15000)
                except Exception:
                    pass
                page.wait_for_timeout(650)
                if args.revert:
                    page.add_style_tag(content=REVERT_CSS)
                    page.wait_for_timeout(120)
                data = page.evaluate(PROBE)
                data["label"] = e["label"]
                data["href"] = href
                shot = os.path.join(roleshots, f"{slug(href)}.png")
                page.screenshot(path=shot, full_page=True)
                data["shot"] = os.path.relpath(shot, ROOT).replace("\\", "/")
                pages[href] = data
                flag = ("SIDEWAYS " + str(data["contentScrollWidth"]) + ">" + str(data["contentClientWidth"])) if (data["contentScrollWidth"] or 0) > (data["contentClientWidth"] or 0) else "ok"
                print(f"[{role}] {e['label'][:20]:<20} {flag:<16} over={len(data['overflow'])} edge={len(data['atEdge'])}")
            # Drawer open/close check once per role.
            page.goto(BASE + "/app", wait_until="networkidle")
            page.wait_for_timeout(400)
            drawer = {}
            btn = page.query_selector(".topbar-menu")
            drawer["menuButton"] = bool(btn)
            if btn:
                box = btn.bounding_box()
                drawer["menuButtonBox"] = box
                btn.evaluate("b => b.click()")
                page.wait_for_timeout(450)
                drawer["openVisible"] = page.evaluate("() => { const s = document.querySelector('.sidebar'); const r = s.getBoundingClientRect(); return getComputedStyle(s).position === 'fixed' ? Math.round(r.right) > 0 : true; }")
                page.screenshot(path=os.path.join(roleshots, "_drawer-open.png"), full_page=False)
                close = page.query_selector(".sidebar-close")
                drawer["closeButton"] = bool(close)
                if close:
                    close.evaluate("b => b.click()")
                    page.wait_for_timeout(500)
                drawer["closedAfter"] = page.evaluate("() => !document.querySelector('.sidebar').classList.contains('open')")
                page.screenshot(path=os.path.join(roleshots, "_drawer-closed.png"), full_page=False)
            report["roles"][role] = {"pages": pages, "drawer": drawer}
            ctx.close()
        browser.close()

    rpath = os.path.join(ROOT, "docs", "mobile-review", f"{args.tag}-{args.width}-report.json")
    with open(rpath, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)
    print("report:", os.path.relpath(rpath, ROOT))


if __name__ == "__main__":
    main()
