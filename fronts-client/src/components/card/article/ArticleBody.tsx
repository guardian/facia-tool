import React, { useEffect } from 'react';
import { css } from '@emotion/react';
import { styled, theme } from 'constants/theme';
import startCase from 'lodash/startCase';
import distanceInWordsStrict from 'date-fns/distance_in_words_strict';
import CardHeading from '../CardHeading';
import BasePlaceholder from '../../BasePlaceholder';
import { getPillarColor } from 'util/getPillarColor';
import CardMetaContainer from '../CardMetaContainer';
import CardContent from '../CardContent';
import { notLiveLabels, liveBlogTones, clipboardId } from 'constants/fronts';
import TextPlaceholder from 'components/TextPlaceholder';
import { ThumbnailSmall, ThumbnailCutout } from 'components/image/Thumbnail';
import CardMetaHeading from '../CardMetaHeading';
import { HoverActionsButtonWrapper } from '../../inputs/HoverActionButtonWrapper';
import {
	HoverViewButton,
	HoverOphanButton,
	HoverDeleteButton,
	HoverAddToClipboardButton,
} from '../../inputs/HoverActionButtons';
import { HoverActionsAreaOverlay } from '../../CollectionHoverItems';
import {
	BoostLevels,
	CardSizes,
	OtherCollectionsOnSameFrontThisCardIsOn,
} from 'types/Collection';
import CardMetaContent from '../CardMetaContent';
import CardDraftMetaContent from '../CardDraftMetaContent';
import DraggableArticleImageContainer from './DraggableArticleImageContainer';
import { media } from 'util/mediaQueries';
import ArticleGraph from './ArticleGraph';
import {
	CinemagraphIcon,
	ConicalFlaskHeadlineIcon,
	ConicalFlaskDocumentIcon,
	LoopIcon,
	VideoIcon,
	YoutubeIcon,
} from '../../icons/Icons';
import CardHeadingContainer from '../CardHeadingContainer';
import CardSettingsDisplay from '../CardSettingsDisplay';
import CircularIconContainer from '../../icons/CircularIconContainer';
import { MediaLabelContainer } from 'components/image/MediaLabelContainer';
import EditModeVisibility from 'components/util/EditModeVisibility';
import PageViewDataWrapper from '../../PageViewDataWrapper';
import ImageAndGraphWrapper from 'components/image/ImageAndGraphWrapper';
import { getPaths } from 'util/paths';
import { Criteria } from 'types/Grid';
import {
	landscape5To4CardImageCriteria,
	portraitCardImageCriteria,
	squareImageCriteria,
} from 'constants/image';
import { Atom, Platform } from '../../../types/Capi';
import { getActiveAtomProperties } from '../../../util/extractAtom';
import { isAtom } from '../../../util/atom';
import { SelfHostedVideoPlayerFormat } from '../../../util/Video';
import {
	IntendedAudienceSignifier,
	IntendedAudienceSignifierProps,
} from '@guardian/stand/IntendedAudienceSignifier';
import { Badge } from '@guardian/stand/Badge';
import { AbTestHeadlineErrorType } from '../../../util/abTests';

type ABStatusMessage =
	| 'Headline test in progress'
	| 'Headline test ends on launch'
	| 'Headline test setup incomplete'
	| 'Headline test ready to launch'
	| 'Headline test staged';

type ABTestTheme = 'active' | 'draft' | 'error';

type Palette = {
	background: string;
	text: string;
	icon: string;
};
type ABTestStatus = {
	message: ABStatusMessage;
	palette: Palette;
};

const ThumbnailPlaceholder = styled(BasePlaceholder)`
	flex-shrink: 0;
	width: 83px;
	height: 50px;
`;

const NotLiveContainer = styled(CardMetaHeading)`
	color: ${theme.base.colors.highlightColor};
`;

const KickerHeading = styled(CardHeading)<{ pillarId?: string }>`
	font-family: TS3TextSans;
	font-weight: bold;
	font-size: ${({ displaySize }) =>
		displaySize === 'small'
			? theme.card.fontSizeSmall
			: theme.card.fontSizeDefault};
	${media.large`font-size: 13px;`}
	color: ${({ pillarId }) => getPillarColor(pillarId, true)};
`;

const ArticleBodyByline = styled.div`
	font-family: TS3TextSans;
	font-weight: bold;
	font-size: ${theme.card.fontSizeDefault};
	font-style: italic;
	padding-top: 5px;
`;

const FirstPublicationDate = styled(CardMetaContent)`
	color: ${theme.colors.green};
`;

const AlsoOnOtherCollectionsSection = styled.div`
	color: ${theme.colors.blackDark};
	font-size: ${theme.card.fontSizeMeta};
	border-top: 1px dotted ${theme.colors.blackLight};
	margin-top: 8px;
	padding-top: 2px;
`;

const AlsoOnOtherCollectionsList = styled.ul`
	padding: 0;
	margin: 0;
	width: max-content;
	position: relative;
	z-index: 10;
`;

const AlsoOnOtherCollectionsListItem = styled.li`
	margin-left: 16px;
`;

const Tone = styled.span`
	font-weight: normal;
`;

const VideoIconContainer = styled(CircularIconContainer)`
	position: absolute;
	bottom: 2px;
	right: 2px;
`;

const ClipboardFirstPublished = styled.div`
	font-size: 11px;
	margin: 4px 4px;
	position: absolute;
	bottom: 0;
	right: 0;
`;

const getABTestThemeColors = (abTestTheme: ABTestTheme): Palette =>
	theme.abTestBadge[abTestTheme];

// Badges fill a row to the right of the meta column, below the content and
// thumbnail, so they only add height to cards that have them
const BadgeWrapper = styled.div`
	grid-column: 2 / -1;
	grid-row: 2;
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	align-items: flex-end;
	gap: 4px;
	padding-top: 4px;
	background-color: ${theme.colors.white};

	&:empty {
		display: none;
	}
`;
const getBadgeStyles = (palette: Palette) => css`
	flex-shrink: 0;
	gap: 4px;
	white-space: nowrap;
	background: ${palette.background};
	color: ${palette.text};
	height: min-content;
`;

const ArticlePageViewData = styled(PageViewDataWrapper)`
	&:empty {
		display: none;
	}
`;

const GridCardContent = styled(CardContent)`
	grid-column: 2;
	grid-row: 1;
`;

const ThumbnailArea = styled(ImageAndGraphWrapper)`
	grid-column: 3;
	grid-row: 1;
`;

interface ArticleBodyProps {
	newspaperPageNumber?: number;
	promotionMetric?: number;
	newspaperEditionDate?: string;
	firstPublicationDate?: string;
	frontPublicationDate?: number;
	scheduledPublicationDate?: string;
	pillarId?: string;
	kicker?: string;
	size?: CardSizes;
	textSize?: CardSizes;
	headline?: string;
	thumbnail?: string | void;
	cutoutThumbnail?: string | void;
	isLive?: boolean;
	urlPath?: string;
	sectionName?: string;
	displayPlaceholders?: boolean;
	uuid: string;
	onDelete?: () => void;
	onAddToClipboard?: () => void;
	isUneditable?: boolean;
	byline?: string;
	showByline?: boolean;
	showQuotedHeadline?: boolean;
	imageHide?: boolean;
	imageSlideshowReplace?: boolean;
	imageReplace?: boolean;
	imageCutoutReplace?: boolean;
	isBreaking?: boolean;
	type?: string;
	showLargeHeadline?: boolean;
	showMeta?: boolean;
	canDragImage?: boolean;
	isDraggingImageOver: boolean;
	boostLevel?: BoostLevels;
	isImmersive?: boolean;
	hasMainVideo?: boolean;
	showMainVideo?: boolean;
	videoReplace?: boolean;
	multimediaSlideshowReplace?: boolean;
	mainMediaVideoAtom?: Atom | undefined;
	replacementVideoAtom?: string | Atom | undefined;
	tone?: string | undefined;
	featureFlagPageViewData?: boolean;
	canShowPageViewData: boolean;
	frontId: string;
	collectionId?: string;
	imageSrcWidth?: string;
	imageSrcHeight?: string;
	imageCriteria?: Criteria;
	collectionType?: string;
	groupIndex?: number;
	otherCollectionsOnSameFrontThisCardIsOn?: OtherCollectionsOnSameFrontThisCardIsOn;
	intendedAudience?: {
		source: IntendedAudienceSignifierProps['source'];
		target: IntendedAudienceSignifierProps['target'];
	};
	abTestEnabled?: boolean;
	hasLiveAbTest?: boolean;
	hasActiveArticleAbTest?: boolean;
	headlineTestError?: AbTestHeadlineErrorType | null;
	hasCapiHeadlineChanged: boolean;
	isHeadlineUpdateIndicatorEnabled: boolean;
}

const determineABTestStatus = (
	hasLiveAbTest: boolean | undefined,
	abTestEnabled: boolean | undefined,
	headlineTestError: AbTestHeadlineErrorType | null | undefined,
	frontId: string,
): ABTestStatus | undefined => {
	if (frontId === clipboardId && abTestEnabled) {
		return {
			message: 'Headline test staged',
			palette: getABTestThemeColors('draft'),
		};
	}
	if (hasLiveAbTest && abTestEnabled) {
		return {
			message: 'Headline test in progress',
			palette: getABTestThemeColors('active'),
		};
	}
	if (hasLiveAbTest && !abTestEnabled) {
		return {
			message: 'Headline test ends on launch',
			palette: getABTestThemeColors('draft'),
		};
	}
	if (!hasLiveAbTest && abTestEnabled && headlineTestError) {
		return {
			message: 'Headline test setup incomplete',
			palette: getABTestThemeColors('error'),
		};
	}
	if (!hasLiveAbTest && abTestEnabled && !headlineTestError) {
		return {
			message: 'Headline test ready to launch',
			palette: getABTestThemeColors('draft'),
		};
	}
	return undefined;
};

const articleBodyDefault = React.memo(
	({
		firstPublicationDate,
		frontPublicationDate,
		scheduledPublicationDate,
		sectionName,
		pillarId,
		kicker,
		size = 'default',
		textSize,
		headline,
		thumbnail,
		cutoutThumbnail,
		isLive,
		urlPath,
		displayPlaceholders,
		onDelete,
		onAddToClipboard,
		isUneditable,
		byline,
		showByline,
		showQuotedHeadline,
		imageHide,
		imageSlideshowReplace,
		imageReplace,
		imageCutoutReplace,
		isBreaking,
		type,
		uuid,
		showLargeHeadline,
		showMeta = true,
		canDragImage = true,
		isDraggingImageOver,
		boostLevel,
		isImmersive,
		tone,
		featureFlagPageViewData,
		canShowPageViewData,
		hasMainVideo,
		showMainVideo,
		videoReplace,
		multimediaSlideshowReplace,
		frontId,
		collectionId,
		newspaperPageNumber,
		promotionMetric,
		imageSrcWidth,
		imageSrcHeight,
		imageCriteria,
		collectionType,
		groupIndex,
		mainMediaVideoAtom,
		replacementVideoAtom,
		otherCollectionsOnSameFrontThisCardIsOn,
		intendedAudience,
		abTestEnabled,
		hasLiveAbTest,
		hasActiveArticleAbTest,
		headlineTestError,
		hasCapiHeadlineChanged,
		isHeadlineUpdateIndicatorEnabled,
	}: ArticleBodyProps) => {
		const displayByline = size === 'default' && showByline && byline;
		const now = Date.now();
		const paths = urlPath ? getPaths(urlPath) : undefined;

		const showThumbnailInLandscape54 =
			imageCriteria &&
			imageCriteria.widthAspectRatio ===
				landscape5To4CardImageCriteria.widthAspectRatio &&
			imageCriteria.heightAspectRatio ===
				landscape5To4CardImageCriteria.heightAspectRatio;
		const showSquareThumbnail =
			imageCriteria &&
			imageCriteria.widthAspectRatio === squareImageCriteria.widthAspectRatio &&
			imageCriteria.heightAspectRatio === squareImageCriteria.heightAspectRatio;
		const showPortraitThumbnail =
			imageCriteria &&
			imageCriteria.widthAspectRatio ===
				portraitCardImageCriteria.widthAspectRatio &&
			imageCriteria.heightAspectRatio ===
				portraitCardImageCriteria.heightAspectRatio;

		const [mainVideoPlatform, setMainVideoPlatform] = React.useState<
			Platform | undefined
		>();
		const [replacementVideoPlatform, setReplacementVideoPlatform] =
			React.useState<Platform | undefined>();
		const [
			mainVideoSelfHostedPlayerFormat,
			setMainVideoSelfHostedPlayerFormat,
		] = React.useState<SelfHostedVideoPlayerFormat>();
		const [
			replacementVideoSelfHostedPlayerFormat,
			setReplacementVideoSelfHostedPlayerFormat,
		] = React.useState<SelfHostedVideoPlayerFormat>();

		useEffect(() => {
			if (!videoReplace || !isAtom(replacementVideoAtom)) {
				return;
			}
			const properties = getActiveAtomProperties(replacementVideoAtom);
			if (properties.platform === 'url') {
				setReplacementVideoSelfHostedPlayerFormat(properties.videoPlayerFormat);
			}
			setReplacementVideoPlatform(properties.platform);
		}, [replacementVideoAtom, videoReplace]);

		useEffect(() => {
			if (mainMediaVideoAtom === undefined || showMainVideo !== true) {
				return;
			}
			const properties = getActiveAtomProperties(mainMediaVideoAtom);
			if (properties.platform === 'url') {
				setMainVideoSelfHostedPlayerFormat(properties.videoPlayerFormat);
			}
			setMainVideoPlatform(properties.platform);
		}, [mainMediaVideoAtom, showMainVideo]);

		const abTestStatus = determineABTestStatus(
			hasLiveAbTest,
			abTestEnabled,
			headlineTestError,
			frontId,
		);

		const isLiveBlog = type === 'liveblog';
		const shouldShowAbTestStatus = !!abTestStatus;
		const shouldShowHeadlineUpdateIndicator =
			isHeadlineUpdateIndicatorEnabled && hasCapiHeadlineChanged && !isLiveBlog;
		return (
			<>
				{showMeta && (
					<CardMetaContainer size={size}>
						{displayPlaceholders && (
							<>
								<TextPlaceholder data-testid="loading-placeholder" />
								{size !== 'small' && <TextPlaceholder width={25} />}
							</>
						)}
						{!displayPlaceholders && size !== 'small' && isLive && (
							<CardMetaHeading
								style={{
									color: getPillarColor(
										pillarId,
										isLive,
										tone === liveBlogTones.dead,
									),
								}}
							>
								{startCase(sectionName)}
								<Tone> / {startCase(tone)}</Tone>
							</CardMetaHeading>
						)}
						{type === 'liveblog' && <CardMetaContent>Liveblog</CardMetaContent>}
						{!isLive && !displayPlaceholders && (
							<NotLiveContainer>
								{firstPublicationDate
									? notLiveLabels.takenDown
									: notLiveLabels.draft}
							</NotLiveContainer>
						)}
						{!!scheduledPublicationDate && !firstPublicationDate && (
							<CardDraftMetaContent title="The time until this article is scheduled to be published.">
								{distanceInWordsStrict(new Date(scheduledPublicationDate), now)}
							</CardDraftMetaContent>
						)}
						<EditModeVisibility visibleMode="editions">
							{!promotionMetric && !!newspaperPageNumber && (
								<CardMetaContent title="The newspaper page number of this article">
									Page {newspaperPageNumber}
								</CardMetaContent>
							)}
						</EditModeVisibility>
						<EditModeVisibility visibleMode="editions">
							{!!promotionMetric && (
								<CardMetaContent title="The newspaper page number of this article">
									Promotion {Math.floor(promotionMetric)}
								</CardMetaContent>
							)}
						</EditModeVisibility>
						{!!frontPublicationDate && (
							<CardMetaContent title="The time elapsed since this card was created in the tool.">
								{distanceInWordsStrict(now, new Date(frontPublicationDate))}
							</CardMetaContent>
						)}
						{!!firstPublicationDate && (
							<FirstPublicationDate title="The time elapsed since this article was first published.">
								{distanceInWordsStrict(new Date(firstPublicationDate), now)}
							</FirstPublicationDate>
						)}
						{intendedAudience && (
							<CardMetaContent title="The intended audience of this article.">
								<IntendedAudienceSignifier {...intendedAudience} />
							</CardMetaContent>
						)}
						{!!otherCollectionsOnSameFrontThisCardIsOn &&
							otherCollectionsOnSameFrontThisCardIsOn.collections.length >
								0 && (
								<AlsoOnOtherCollectionsSection>
									Also on:
									<AlsoOnOtherCollectionsList>
										{otherCollectionsOnSameFrontThisCardIsOn.collections.map(
											(collection) => {
												return (
													<AlsoOnOtherCollectionsListItem
														key={collection.collectionUuid}
													>
														{collection.displayName}
													</AlsoOnOtherCollectionsListItem>
												);
											},
										)}
									</AlsoOnOtherCollectionsList>
								</AlsoOnOtherCollectionsSection>
							)}
					</CardMetaContainer>
				)}
				<GridCardContent displaySize={size} textSize={textSize}>
					<CardSettingsDisplay
						collectionType={collectionType}
						isBreaking={isBreaking}
						showByline={showByline}
						showQuotedHeadline={showQuotedHeadline}
						showLargeHeadline={showLargeHeadline}
						boostLevel={boostLevel}
						isImmersive={isImmersive}
						groupIndex={groupIndex}
					/>
					<CardHeadingContainer size={size}>
						{displayPlaceholders && (
							<>
								<TextPlaceholder />
								{size !== 'small' && <TextPlaceholder width={25} />}
							</>
						)}
						{kicker && (
							<KickerHeading
								displaySize={size}
								pillarId={pillarId}
								data-testid="kicker"
							>
								{`${kicker} `}
							</KickerHeading>
						)}
						<CardHeading html data-testid="headline" displaySize={size}>
							{headline}
						</CardHeading>
						{intendedAudience && !showMeta && (
							<CardMetaContent title="The intended audience of this article.">
								<IntendedAudienceSignifier {...intendedAudience} />
							</CardMetaContent>
						)}
						{displayByline && <ArticleBodyByline>{byline}</ArticleBodyByline>}
					</CardHeadingContainer>
				</GridCardContent>
				<ThumbnailArea size={size}>
					{featureFlagPageViewData && canShowPageViewData && collectionId && (
						<ArticlePageViewData data-testid="page-view-graph">
							<ArticleGraph
								articleId={uuid}
								collectionId={collectionId}
								frontId={frontId}
							/>
						</ArticlePageViewData>
					)}

					{size !== 'small' &&
						(displayPlaceholders ? (
							<ThumbnailPlaceholder />
						) : (
							<DraggableArticleImageContainer id={uuid} canDrag={canDragImage}>
								<ThumbnailSmall
									imageHide={imageHide}
									url={thumbnail}
									isDraggingImageOver={isDraggingImageOver}
									showPortrait={showPortraitThumbnail}
									showLandscape54={showThumbnailInLandscape54}
									showSquareThumbnail={showSquareThumbnail}
								>
									{cutoutThumbnail ? (
										<ThumbnailCutout src={cutoutThumbnail} />
									) : null}
									{(hasMainVideo || videoReplace) &&
										(mainVideoPlatform === 'youtube' ||
											replacementVideoPlatform === 'youtube') && (
											<VideoIconContainer title="This media has a YouTube video.">
												<YoutubeIcon />
											</VideoIconContainer>
										)}
									{(mainVideoSelfHostedPlayerFormat === 'loop' ||
										replacementVideoSelfHostedPlayerFormat === 'loop') && (
										<VideoIconContainer title="This media has a loop.">
											<LoopIcon />
										</VideoIconContainer>
									)}
									{(mainVideoSelfHostedPlayerFormat === 'cinemagraph' ||
										replacementVideoSelfHostedPlayerFormat ===
											'cinemagraph') && (
										<VideoIconContainer title="This media has a cinemagraph.">
											<CinemagraphIcon />
										</VideoIconContainer>
									)}
									{(mainVideoSelfHostedPlayerFormat === 'default' ||
										replacementVideoSelfHostedPlayerFormat === 'default') && (
										<VideoIconContainer title="This media has a Non-Youtube video.">
											<VideoIcon />
										</VideoIconContainer>
									)}
								</ThumbnailSmall>
								<MediaLabelContainer
									imageSlideshowReplace={imageSlideshowReplace}
									imageReplace={imageReplace}
									imageCutoutReplace={imageCutoutReplace}
									showMainVideo={showMainVideo}
									videoReplace={videoReplace}
									hasMainVideo={hasMainVideo}
									mainVideoPlatform={mainVideoPlatform}
									mainVideoSelfHostedPlayerFormat={
										mainVideoSelfHostedPlayerFormat
									}
									replacementVideoPlatform={replacementVideoPlatform}
									replacementVideoSelfHostedPlayerFormat={
										replacementVideoSelfHostedPlayerFormat
									}
									multimediaSlideshowReplace={multimediaSlideshowReplace}
								/>
								{!collectionId && firstPublicationDate && (
									<ClipboardFirstPublished title="The time elapsed since this article was first published.">
										{distanceInWordsStrict(
											Date.now(),
											new Date(firstPublicationDate),
										)}
									</ClipboardFirstPublished>
								)}
							</DraggableArticleImageContainer>
						))}
				</ThumbnailArea>

				<BadgeWrapper>
					{shouldShowHeadlineUpdateIndicator && (
						<Badge
							size="sm"
							weight="strong"
							cssOverrides={getBadgeStyles(theme.headlineUpdateBadge)}
						>
							Headline updated
						</Badge>
					)}
					{hasActiveArticleAbTest && (
						<Badge
							size="sm"
							weight="strong"
							cssOverrides={getBadgeStyles(theme.articleAbTestBadge)}
							data-testid="article-ab-test-status"
						>
							<ConicalFlaskDocumentIcon
								size={'s'}
								fill={theme.articleAbTestBadge.icon}
							/>
							Article test in progress
						</Badge>
					)}
					{shouldShowAbTestStatus && (
						<Badge
							size="sm"
							weight="strong"
							cssOverrides={getBadgeStyles(abTestStatus.palette)}
							data-testid="ab-test-status"
						>
							<ConicalFlaskHeadlineIcon
								size={'s'}
								fill={abTestStatus.palette.icon}
							/>

							{abTestStatus.message}
						</Badge>
					)}
				</BadgeWrapper>

				<HoverActionsAreaOverlay disabled={isUneditable}>
					<HoverActionsButtonWrapper
						size={size}
						toolTipPosition={'top'}
						toolTipAlign={'right'}
						urlPath={urlPath}
						renderButtons={(props) => (
							<>
								{urlPath && (
									<HoverViewButton
										hoverText="View"
										href={isLive ? paths?.live : paths?.preview}
										{...props}
									/>
								)}
								{isLive && (
									<HoverOphanButton
										{...props}
										href={paths?.ophan}
										hoverText="Ophan"
									/>
								)}
								{onAddToClipboard && (
									<HoverAddToClipboardButton
										onAddToClipboard={onAddToClipboard}
										hoverText="Clipboard"
										{...props}
									/>
								)}
								{onDelete && (
									<HoverDeleteButton
										onDelete={onDelete}
										hoverText="Delete"
										{...props}
									/>
								)}
							</>
						)}
					/>
				</HoverActionsAreaOverlay>
			</>
		);
	},
);

export { ArticleBodyProps };

export default articleBodyDefault;
