import pageConfig from 'util/extractConfigFromPage';

const previewPRODDomain = 'preview.gutools.co.uk';
const previewCODEDomain = 'preview.code.dev-gutools.co.uk';

const emailPreviewPRODDomain = 'email-rendering-preview.gutools.co.uk';
const emailPreviewCODEDomain = 'email-rendering-preview.code.dev-gutools.co.uk';
/**
 * We use email-rendering-preview even for 'Live' because it supports pan-domain-auth and email-rendering.guardianapis.com does not (yet)
 *
 * TODO: Update this when email-rendering.guardianapis.com supports panda
 */
const emailPreviewUrlPROD = `https://${emailPreviewPRODDomain}/fronts/`;
const emailPreviewUrlCODE = `https://${emailPreviewCODEDomain}/fronts/`;
const emailLiveUrlPROD = emailPreviewUrlPROD;
const emailLiveUrlCODE = emailPreviewUrlCODE;

export default {
	base: {
		mainDomain: 'www.theguardian.com',
		mainDomainShort: 'theguardian.com',
		frontendDomain: 'frontend.gutools.co.uk',
		previewPRODDomain,
		previewCODEDomain,
		shortDomain: 'gu.com',
		capi: 'content.guardianapis.com',
	},
	media: {
		apiBaseUrl: pageConfig.baseUrls.apiBaseUrl,
		mediaBaseUrl: 'https://media',
		usageBaseUrl: '/api/usage',
		imgIXDomainExpr: /^https:\/\/i\.guim\.co\.uk\/img\/static\//,
		imageCdnDomain: '.guim.co.uk',
		staticImageCdnDomain: 'https://static.guim.co.uk/',
		imageCdnDomainExpr: /^https:\/\/(.*)\.guim\.co\.uk\//,
	},
	video: {
		videoBaseUrl: 'https://video',
		mediaAtomMakerPath: '/videos/',
		capiMediaAtomPath: 'atom/video/',
	},
	multimediaSlideshow: {
		capiAtomPath: 'atom/multimediaslideshow/',
	},
	capiLiveUrl: '/api/live',
	capiPreviewUrl: '/api/preview',
	recipes: 'https://recipes.guardianapis.com',
	codeRecipes: 'https://recipes.code.dev-guardianapis.com',
	manageEditions: '/manage-editions/',
	appRoot: 'v2',
	editionsCardBuilder: 'https://editions-card-builder.gutools.co.uk',
	atomWorkshopUrlCODE: 'https://atomworkshop.code.dev-gutools.co.uk',
	atomWorkshopUrlPROD: 'https://atomworkshop.gutools.co.uk',
	previewUrlCODE: `https://${previewCODEDomain}/responsive-viewer/https://${previewCODEDomain}/`,
	previewUrlPROD: `https://${previewPRODDomain}/responsive-viewer/https://${previewPRODDomain}/`,
	emailPreviewUrlCODE: `https://${previewCODEDomain}/responsive-viewer/${emailPreviewUrlCODE}`,
	emailPreviewUrlPROD: `https://${previewPRODDomain}/responsive-viewer/${emailPreviewUrlPROD}`,
	liveUrlCODE: 'https://m.code.dev-theguardian.com/',
	liveUrlPROD: 'https://www.theguardian.com/',
	emailLiveUrlCODE,
	emailLiveUrlPROD,
	ophanFrontsTests: 'https://dashboard.ophan.co.uk/fronts-tests',
};
