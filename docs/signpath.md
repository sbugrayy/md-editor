# SignPath Foundation: başvuru ve kurulum

SignPath Foundation, açık kaynak projelere Windows kod imzalama sertifikasını ücretsiz veriyor. Sertifika
SignPath Foundation adına düzenlenir; Windows'ta yayıncı olarak o ad görünür. Yalnızca Windows
(`.exe`, `.msi`) imzalanır; macOS ve Linux kapsam dışıdır.

Koşulların kaynağı: <https://signpath.org/terms>. Başvuru formu: <https://signpath.org/apply>.

## 1. Başvurudan önce

| Koşul (SignPath) | Mdot'ta durum |
|---|---|
| OSI onaylı lisans, ticari çift lisans yok | GPL-3.0, tek lisans ✔ |
| Tescilli bileşen yok | Yok; bağımlılıklar `THIRD-PARTY-NOTICES.md`'de ✔ |
| Zararlı yazılım yok, hacking aracı değil | ✔ |
| Aktif bakım | ✔ (sürekli commit, Dependabot, haftalık denetim) |
| İmzalanacak biçimde **yayımlanmış** sürüm | **Eksik:** v0.4.0 hâlâ taslak (aşağıdaki 2. nota bak) |
| İşlev, indirme sayfasında anlatılmış | README "Download" ve "Features" ✔ |
| "Code signing policy" bölümü, ana sayfadan ve indirme sayfasından bağlantılı | README'de `## Code signing policy` ✔ (bu PR) |
| Zorunlu atıf cümlesi | README'de ✔ |
| Gizlilik açıklaması | README "Privacy" + policy bölümü ✔ |
| Kaldırma yönergesi | README "Uninstall" ✔ (bu PR) |
| Takım rolleri: yazar, gözden geçiren, onaylayan | Hepsi @sbugrayy (README'de yazılı) |
| Her ekip üyesi için **MFA** (GitHub + SignPath) | **Sen yapacaksın:** GitHub hesabında 2FA açık olmalı |
| Derleme GitHub tarafından barındırılan runner'larda, CI'dan | `release.yml` ✔ |
| "Doğrulanabilir itibar" | **Zayıf nokta**, aşağıya bak |

### Notlar

1. **İtibar.** SignPath başvuruda projenin itibarını bir kez doğrular ve ölçütünü yayımlamıyor. Mdot 1 Aralık
   2026'da açıldı; şimdi 0 yıldız, 3 yayımlanmış sürümde toplam ~50 indirme var ve depo açıklaması/konu
   etiketi yok. Kabul garanti değil; ret durumunda itiraz yolu yok (şartlar sayfası). Başvurmanın bir maliyeti
   yok, ama itibarı artırmak şansı yükseltir: Medium yazısı, depo açıklaması ve etiketleri (`markdown`,
   `tauri`, `editor`), yıldız/indirme.
2. **v0.4.0 taslağı yanlış sürümü taşıyor.** Taslaktaki dosyalar `Mdot_0.3.0_…` adında: etiket atılırken
   `package.json`, `Cargo.toml` ve `tauri.conf.json` hâlâ 0.3.0'dı. Bu hâliyle yayımlanmamalı (uygulama
   içinde "0.3.0" görünür, güncelleme denetimi şaşar). Sürümü 0.4.0'a çekip etiketi yeniden atmak gerekiyor.
   Başvuruda "yayımlanmış sürüm" olarak bu doğru sürüm gösterilmeli.
3. **GitHub 2FA:** <https://github.com/settings/security> adresinden kontrol et.

## 2. Başvuru metni (İngilizce, forma yapıştır)

Form alanlarının adlarını sayfa JavaScript ile çizdiği için okuyamadım; aşağıdakiler genel karşılıklar.

**Project name:** Mdot

**Project URL / repository:** https://github.com/sbugrayy/mdot

**License:** GPL-3.0 (single license, no dual licensing, no proprietary components)

**Download page:** https://github.com/sbugrayy/mdot/releases

**Code signing policy page:** https://github.com/sbugrayy/mdot#code-signing-policy

**Privacy policy:** https://github.com/sbugrayy/mdot#privacy

**Short description:**
Mdot is a tiny, fast, cross-platform Markdown viewer and editor for Windows, macOS and Linux, built with Tauri 2.
It opens `.md` files in a clean reading view with GitHub-style rendering, math and diagrams, and lets you
edit them in place (live preview or plain source, split view, tabs). Installers are under 10 MB. It has no
accounts, no telemetry and no analytics; documents never leave the computer. The only network request is a
once-a-day check of GitHub's "latest release" endpoint, which sends nothing about the user or their files.

**Why signing matters for this project:**
Mdot is a small free tool for people who just double-click a `.md` file. Unsigned Windows installers trigger
the SmartScreen "unknown publisher" warning, which scares away exactly the casual users it is made for. We
cannot afford a commercial certificate; the project is non-commercial and will stay that way.

**Build and release process:**
Releases are built only by GitHub Actions (`.github/workflows/release.yml`) on GitHub-hosted runners, from a
version tag in the public repository, using `tauri-apps/tauri-action`. The workflow uploads the unsigned
Windows installers as a GitHub artifact and submits them with `signpath/github-action-submit-signing-request`.
Every release is a draft until the maintainer reviews it and approves the signing request by hand in SignPath.
A CI gate fails the build if any installer exceeds the size budget.

**Team and roles:**
One maintainer, [@sbugrayy](https://github.com/sbugrayy), is author, reviewer and approver. Pull requests from
others (and from Dependabot) are reviewed by the maintainer before merging. MFA is required on the GitHub and
SignPath accounts and will be enabled before signing starts.

**Security practices:** strict Content-Security-Policy; minimal Tauri capabilities (no filesystem or shell
plugins; only the dialog and window permissions the app needs); `cargo audit` and `npm audit` run weekly and on
every dependency change in CI; third-party license notices are generated and checked in CI; private
vulnerability reporting is enabled (`SECURITY.md`).

**What gets signed:** the Windows NSIS installer (`Mdot_<version>_x64-setup.exe`) and the MSI
(`Mdot_<version>_x64_en-US.msi`). Product name is "Mdot" and the product version is the same in every build.

**Uninstall:** the installers register a standard Windows uninstaller; see the README.

## 3. Kabul edilince (tek seferlik kurulum)

SignPath'ten gelen e-postadaki adımlarla bir organizasyon ve proje oluşur. Sonra:

1. **SignPath'te proje**: slug `mdot`. *Trusted build systems* içinde hazır **GitHub.com** sistemini organizasyona
   ekle ve projeye bağla; **SignPath GitHub App**'i bu depo için kur (denetim kaydı için gerekli).
2. **Artifact configuration** (zip kökü, çünkü `upload-artifact` zip üretir). Öneri; öğe adlarını SignPath
   düzenleyicisinde doğrula:
   ```xml
   <artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
     <zip-file>
       <pe-file path="Mdot_*_x64-setup.exe">
         <authenticode-sign/>
       </pe-file>
       <msi-file path="Mdot_*_x64_en-US.msi">
         <authenticode-sign/>
       </msi-file>
     </zip-file>
   </artifact-configuration>
   ```
   Ürün adı (`Mdot`) ve sürümün her derlemede aynı olması için metadata kısıtlamalarını da ekle (SignPath şartı).
   Not: yalnızca dış `.msi`/`setup.exe` imzalanır; içindeki `mdot.exe` imzasız kalır, bu yaygın bir uzlaşma.
3. **Signing policy**: slug `release-signing`, *manual approval* açık, onaylayan sen. Runner kısıtı:
   `require_github_hosted: true`.
4. **GitHub deposu → Settings → Secrets and variables → Actions**:
   - Secret: `SIGNPATH_API_TOKEN` (SignPath'te bir *CI user* oluştur, tokenını kopyala)
   - Variables: `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG` (`mdot`), `SIGNPATH_SIGNING_POLICY_SLUG`
     (`release-signing`)
   `SIGNPATH_ORGANIZATION_ID` tanımlanınca `release.yml`'deki imzalama adımları kendiliğinden devreye girer;
   tanımlı değilken atlanırlar.
5. Bir sonraki etiket sonrası Windows işi imzalama isteğini gönderir ve **sen SignPath'te onaylayana kadar
   bekler** (en fazla 1 saat). Onaydan sonra imzalı dosyalar taslak sürümdeki imzasızların yerine geçer ve
   boyut kapısı imzalı dosyaları ölçer. Onay gelmezse iş zaman aşımına uğrar; taslakta imzasız dosyalar kalır.
6. İlk imzalı sürümden sonra README'deki `> **Status:** …` notunu sil ve "First launch" bölümündeki Windows
   maddesini güncelle (macOS maddesi kalır).
