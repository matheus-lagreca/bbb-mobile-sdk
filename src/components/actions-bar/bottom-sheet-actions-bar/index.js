import React, {
  useCallback, useEffect, useMemo, useRef, useState
} from 'react';
import { View } from 'react-native';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useHeaderHeight } from '@react-navigation/elements';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import useDeviceLayout from '../../../hooks/use-device-layout';
import ActionsBar from '../index';
import { setExpandActionsBar, setDetailedInfo } from '../../../store/redux/slices/wide-app/layout';
import DebugControl from '../debug-control';
import AudioButton from '../audio-button';
import Screenshare from '../screenshare-button';
import DeviceSelectorControl from '../audio-device-selector-control';
import PluginSelectorRows from '../plugin-selector-rows';
import Settings from '../../../../settings.json';
import LayoutConstants from '../../../constants/layout';
import Styled from './styles';

// Landscape: the expanded sheet never takes more than this share of the height
const LANDSCAPE_MAX_EXPANDED_RATIO = 0.8;

// The height of the library's default handle: padding 10 above and below a 4 dp indicator.
const HANDLE_HEIGHT = 24;

const BottomSheetActionsBar = ({ alwaysOpen }) => {
  // ref
  const bottomSheetRef = useRef(null);
  const route = useRoute();
  const { width: windowWidth, height: windowHeight, isLandscape } = useDeviceLayout();
  // Natural width of the row of buttons, so the sheet can be cut to it in
  // landscape (only spans horizontally where the buttons are)
  const [actionsBarWidth, setActionsBarWidth] = useState(0);
  const dispatch = useDispatch();
  // Android nav bar (3-button mode) / iOS home indicator: the app is drawn
  // edge-to-edge, so the sheet is lifted above the bar (bottomInset) and the
  // strip behind the bar is painted with the sheet's color while it is open.
  const { top: topSafeInset, bottom: bottomInset } = useSafeAreaInsets();
  // A screen with no header starts under the status bar, so a tall sheet must stop below it.
  const topInset = useHeaderHeight() > 0 ? 0 : topSafeInset;
  const [actionsBarHeight, setActionsBarHeight] = useState(0);
  const [controlsHeight, setControlsHeight] = useState(0);

  const detailedInfo = useSelector((state) => state.layout.detailedInfo);
  const expandedActionsBar = useSelector((state) => state.layout.expandActionsBar);
  const isModalShow = useSelector((state) => state.modal.isShow);

  const renderWithOpacity = route.name === 'FullscreenWrapperScreen'
    || route.name === 'UserNotesScreen';
  const { showDebugToggle, showNotImplementedFeatures } = Settings;

  const currentStyles = Styled[renderWithOpacity ? 'opacityStyles' : 'styles'];
  const contentPadding = currentStyles.contentContainer.padding;

  // variables
  const handleSizeOfActionsBar = () => {
    const variables = [showDebugToggle, showNotImplementedFeatures, true, true];
    return variables.reduce(
      (base, item) => base + (item ? 50 : 0),
      LayoutConstants.ACTIONS_BAR_COLLAPSED_HEIGHT
    );
  };

  // The expanded point fits the bar and the rows as laid out. Until both are measured, the
  // per-row estimate stands, so an early expand() opens near the right height.
  const snapPoints = useMemo(() => {
    if (isLandscape) {
      // Compact row of buttons, plus an expanded point with the same extra
      // controls as portrait (audio output, …). Capped to the short screen;
      // the controls are in a scroll view.
      const extraControlsHeight = handleSizeOfActionsBar()
        - LayoutConstants.ACTIONS_BAR_COLLAPSED_HEIGHT;
      const expanded = Math.min(
        LayoutConstants.ACTIONS_BAR_LANDSCAPE_HEIGHT + extraControlsHeight,
        windowHeight * LANDSCAPE_MAX_EXPANDED_RATIO,
      );
      return [LayoutConstants.ACTIONS_BAR_LANDSCAPE_HEIGHT, expanded];
    }
    const collapsed = LayoutConstants.ACTIONS_BAR_COLLAPSED_HEIGHT;
    const expanded = actionsBarHeight > 0 && controlsHeight > 0
      ? Math.ceil(HANDLE_HEIGHT + 2 * contentPadding + actionsBarHeight + controlsHeight)
      : handleSizeOfActionsBar();
    // With dynamic sizing off the library does not sort the points: index 1 must stay the
    // taller one.
    return [collapsed, Math.max(expanded, collapsed + 1)];
  }, [isLandscape, windowHeight, actionsBarHeight, controlsHeight, contentPadding]);

  // Landscape: cut the sides without buttons off the sheet
  const sideMargin = isLandscape && actionsBarWidth > 0
    ? Math.max((windowWidth - actionsBarWidth) / 2 - Styled.LANDSCAPE_SIDE_PADDING, 0)
    : 0;
  const sheetStyle = [currentStyles.style, { marginHorizontal: sideMargin }];

  const onActionsBarLayout = ({ nativeEvent: { layout } }) => {
    const width = Math.round(layout.width);
    if (width !== actionsBarWidth) setActionsBarWidth(width);
    setActionsBarHeight(layout.height);
  };

  // callbacks
  const handleSheetChanges = useCallback((index) => {
    if (index === -1) {
      dispatch(setDetailedInfo(false));
    }
  }, []);

  useEffect(() => {
    if (detailedInfo) {
      bottomSheetRef.current?.snapToIndex?.(0);
    } else {
      bottomSheetRef.current?.close?.();
    }
  }, [detailedInfo]);

  useEffect(() => {
    if (expandedActionsBar) {
      // Never ask for a snap point the sheet doesn't have: that throws a
      // render error and takes the whole conference down
      bottomSheetRef.current?.snapToIndex?.(Math.min(1, snapPoints.length - 1));
      dispatch(setExpandActionsBar(false));
    }
  }, [expandedActionsBar]);

  // A plugin row was tapped. The sheet closes itself: the drawer can expand it while a modal
  // is already shown, and then neither the detailedInfo nor the isModalShow effect runs.
  const closeForList = useCallback(() => {
    dispatch(setDetailedInfo(false));
    bottomSheetRef.current?.close?.();
  }, []);

  useEffect(() => {
    if (isModalShow) {
      dispatch(setDetailedInfo(false));
      bottomSheetRef.current?.snapToIndex?.(-1);
    }
  }, [isModalShow]);

  // renders
  return (
    <>
      {detailedInfo && bottomInset > 0 && (
        <View
          pointerEvents="none"
          style={[
            currentStyles.backgroundStyle,
            Styled.insetFiller(bottomInset),
            { marginHorizontal: sideMargin },
          ]}
        />
      )}
      <BottomSheet
        // Remount on rotation: a closed sheet keeps its old closed position
        // (the previous screen height), so after landscape -> portrait it would
        // float mid-screen until the next touch. Open/closed comes from
        // detailedInfo, so nothing is lost.
        key={isLandscape ? 'landscape' : 'portrait'}
        ref={bottomSheetRef}
        index={detailedInfo ? 0 : -1}
        enablePanDownToClose={!alwaysOpen}
        enableDynamicSizing={false}
        snapPoints={snapPoints}
        topInset={topInset}
        bottomInset={bottomInset}
        handleIndicatorStyle={currentStyles.indicatorStyle}
        style={sheetStyle}
        handleStyle={[
          currentStyles.handleStyle,
          isLandscape && Styled.landscapeStyles.handleStyle,
        ]}
        backgroundStyle={currentStyles.backgroundStyle}
        onChange={handleSheetChanges}
      >
        <View
          style={[
            currentStyles.contentContainer,
            isLandscape && Styled.landscapeStyles.contentContainer,
          ]}
        >
          <View onLayout={onActionsBarLayout}>
            <ActionsBar style={isLandscape ? Styled.landscapeStyles.actionsBar : undefined} />
          </View>
          <BottomSheetScrollView onContentSizeChange={(width, height) => setControlsHeight(height)}>
            <Styled.ControlsContainer>
              <PluginSelectorRows onOpenList={closeForList} />
              <DeviceSelectorControl />
              <AudioButton />
              <DebugControl />
              <Screenshare />
            </Styled.ControlsContainer>
          </BottomSheetScrollView>
        </View>
      </BottomSheet>
    </>
  );
};

export default BottomSheetActionsBar;
