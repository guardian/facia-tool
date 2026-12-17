import React from 'react';
import { connect } from 'react-redux';
import { styled, theme } from 'constants/theme';
import { events } from 'services/GA';

import type { State } from 'types/State';
import { Dispatch } from 'types/Store';
import { selectHasUnpublishedChanges } from 'selectors/frontsSelectors';
import { openCollectionsAndFetchTheirArticles } from 'actions/Collections';

import { Collection, CardSets, Card } from 'types/Collection';
import { createCollectionId } from 'components/CollectionDisplay';
import ButtonDefault from 'components/inputs/ButtonCircular';
import {
	createSelectCollection,
	createSelectCardsInCollection,
	createSelectAllLiveAndDraftCardsInCollection,
	selectExternalArticleFromCard,
} from 'selectors/shared';
import EditModeVisibility from 'components/util/EditModeVisibility';
import { createSelectCollectionIdsWithOpenForms } from 'bundles/frontsUI';
import { css } from 'styled-components';
import {
	ConicalFlaskDocumentIcon,
	ConicalFlaskHeadlineIcon,
} from 'components/icons/Icons';
import {
	hasActiveAbTestOnCard,
	hasActiveArticleAbTest,
} from '../../util/abTests';

interface FrontCollectionOverviewContainerProps {
	frontId: string;
	collectionId: string;
	browsingStage: CardSets;
	isSelected: boolean;
}

type FrontCollectionOverviewProps = FrontCollectionOverviewContainerProps & {
	collection: Collection | undefined;
	cardCount: number;
	openCollection: (id: string) => void;
	hasUnpublishedChanges: boolean;
	hasOpenForms: boolean;
	liveAndDraftCards: Card[];
	hasArticleAbTest: boolean;
};

const Container = styled.div<{
	isSelected: boolean;
	isSecondaryContainer: boolean;
}>`
	align-items: center;
	appearance: none;
	border: solid 1px ${theme.base.colors.borderColor};
	border-radius: 1.25em;
	color: inherit;
	cursor: pointer;
	display: flex;
	font-family: TS3TextSans;
	font-size: 14px;
	min-height: 2.5em;
	margin-top: 0.75em;
	padding: 0.55em 0.75em;
	text-align: left;
	text-decoration: none;
	transition: background-color 0.3s;
	${({ isSecondaryContainer }) =>
		isSecondaryContainer
			? css`
					margin-left: 0.75em;
					background-color: ${theme.base.colors.backgroundColorLight};
				`
			: css`
					background-color: ${theme.base.colors.backgroundColor};
				`};

	${(props) =>
		props.isSelected && `background-color: ${props.theme.colors.whiteDark}`}

	&:hover {
		background-color: ${theme.colors.whiteDark};
	}

	&:focus {
		outline: none;
	}
`;

const TextContainerLeft = styled.div`
	flex: 1 1;
	font-size: 14px;
`;

const TextContainerRight = styled.div`
	display: flex;
	flex-direction: column;
	font-size: 14px;
	align-items: center;
	gap: 2px;
`;

const Name = styled.span<{ isSecondaryContainer: boolean }>`
	color: ${theme.base.colors.text};
	font-weight: bold;
	padding-right: 0.25em;
	${({ isSecondaryContainer }) =>
		isSecondaryContainer &&
		css`
			font-family: TS3TextSans;
			font-weight: normal;
		`}
`;

const ItemCount = styled.span`
	white-space: nowrap;
`;

const StatusWarning = styled(ButtonDefault)`
	outline: transparent;
	color: ${theme.button.color};
	height: 18px;
	width: 18px;
	&:hover,
	&:active {
		outline: transparent;
	}
`;

const TestIndicator = styled(ButtonDefault)`
	display: flex;
	align-items: center;
	justify-content: center;
	height: 18px;
	width: 18px;
	&&:hover,
	&&:active {
		background: transparent;
	}
	background: transparent;
`;

const CollectionOverview = ({
	collection,
	cardCount,
	openCollection,
	frontId,
	hasUnpublishedChanges,
	isSelected,
	hasOpenForms,
	liveAndDraftCards,
	hasArticleAbTest,
}: FrontCollectionOverviewProps) => {
	return collection ? (
		<Container
			onClick={(e: React.MouseEvent) => {
				e.preventDefault();
				events.overviewItemClicked(frontId);
				const el = document.getElementById(
					createCollectionId(collection, frontId),
				);
				if (el) {
					el.scrollIntoView({
						behavior: 'smooth',
						inline: 'start',
						block: 'start',
					});
				}
				openCollection(collection.id);
			}}
			isSelected={isSelected}
			isSecondaryContainer={
				collection.metadata?.some((tag) => tag.type === 'Secondary') ?? false
			}
		>
			<TextContainerLeft>
				<Name
					isSecondaryContainer={
						collection.metadata?.some((tag) => tag.type === 'Secondary') ??
						false
					}
				>
					{collection.displayName}
				</Name>
				<ItemCount>({cardCount})</ItemCount>
			</TextContainerLeft>
			<TextContainerRight>
				{!!hasOpenForms && (
					<StatusWarning
						priority="default"
						size="s"
						title="This collection has open forms"
					>
						!
					</StatusWarning>
				)}
				{collection &&
					collection.lastUpdated &&
					(!!hasUnpublishedChanges ? (
						<EditModeVisibility visibleMode="fronts">
							<StatusWarning
								priority="primary"
								size="s"
								title="Collection changes have not been launched"
							>
								!
							</StatusWarning>
						</EditModeVisibility>
					) : null)}
				{liveAndDraftCards.some((card) => hasActiveAbTestOnCard(card)) && (
					<EditModeVisibility visibleMode="fronts">
						<TestIndicator priority="primary" size="s" title="Active tests">
							<ConicalFlaskHeadlineIcon
								size={'s'}
								fill={theme.abTest.active.background}
							/>
						</TestIndicator>
					</EditModeVisibility>
				)}
				{hasArticleAbTest && (
					<EditModeVisibility visibleMode="fronts">
						<TestIndicator
							priority="primary"
							size="s"
							title="Article test in progress"
						>
							<ConicalFlaskDocumentIcon
								size={'s'}
								fill={theme.articleAbTestBadge.icon}
							/>
						</TestIndicator>
					</EditModeVisibility>
				)}
			</TextContainerRight>
		</Container>
	) : null;
};
const mapStateToProps = () => {
	const selectCollection = createSelectCollection();
	const selectCardsInCollection = createSelectCardsInCollection();
	const selectCollectionIdsWithOpenForms =
		createSelectCollectionIdsWithOpenForms();

	const selectLiveAndDraftCards =
		createSelectAllLiveAndDraftCardsInCollection();
	return (
		state: State,
		{
			frontId,
			collectionId,
			browsingStage: collectionSet,
		}: FrontCollectionOverviewContainerProps,
	) => {
		const liveAndDraftCards = selectLiveAndDraftCards(state, collectionId);
		return {
			collection: selectCollection(state, {
				collectionId,
			}),
			cardCount: selectCardsInCollection(state, {
				collectionSet,
				collectionId,
				includeSupportingArticles: false,
			}).length,
			hasUnpublishedChanges: selectHasUnpublishedChanges(state, {
				collectionId,
			}),
			hasOpenForms:
				selectCollectionIdsWithOpenForms(state, { frontId }).indexOf(
					collectionId,
				) !== -1,
			liveAndDraftCards: liveAndDraftCards,
			hasArticleAbTest: liveAndDraftCards.some((card) =>
				hasActiveArticleAbTest(selectExternalArticleFromCard(state, card.uuid)),
			),
		};
	};
};

const mapDispatchToProps = (
	dispatch: Dispatch,
	props: FrontCollectionOverviewContainerProps,
) => ({
	openCollection: (id: string) =>
		dispatch(
			openCollectionsAndFetchTheirArticles(
				[id],
				props.frontId,
				props.browsingStage,
			),
		),
});

export default connect(mapStateToProps, mapDispatchToProps)(CollectionOverview);
