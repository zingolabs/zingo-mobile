/* eslint-disable react-native/no-inline-styles */
import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Linking, View } from 'react-native';

import { useTheme } from '@app/theme';
import BottomSheet, {
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { getVersion } from 'react-native-device-info';
import Button from '@ui/primitives/Button';
import WhatsNewSheet from '@ui/widgets/WhatsNewSheet';
import { whatsNewFor } from '@app/releases/whatsNew';

import FadeText from '@ui/primitives/FadeText';
import AppSheet from '@ui/primitives/AppSheet';
import { AppDrawerParamList } from '@app/types';
import { ContextAppLoaded } from '@app/context';
import Header from '@ui/widgets/Header';
import DetailLine from '@ui/widgets/DetailLine';
import { getZingoName, getZingoVersion } from '@app/utils/ZingoAppData';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFullSheetSnapPoints } from '@app/hooks/useFullSheetSnapPoints';
import { useScrollEdges } from '@ui/widgets/ScrollEdges';
import Text from '@ui/primitives/Text';
import Tag from '@ui/widgets/Tag';
import { space8 } from '@app/theme';
import Utils from '@app/utils';
import { checkForRelease, useNewRelease } from '@app/updates/newRelease';

type AboutProps = NativeStackScreenProps<AppDrawerParamList, 'About'>;

const About: React.FunctionComponent<AboutProps> = ({ navigation }) => {
  const context = useContext(ContextAppLoaded);
  const { zingolibVersion, translate, mixnetView, language } = context;
  const { known, loaded, eligible, notify } = useNewRelease();
  const unasked =
    loaded &&
    eligible &&
    notify &&
    !known &&
    mixnetView.kind === 'transport' &&
    mixnetView.statusKey === 'mixnet.status.ready';

  useEffect(() => {
    if (unasked) {
      checkForRelease();
    }
  }, [unasked]);
  const { colors } = useTheme();
  const { edges, fades } = useScrollEdges({ surface: 'surface' });

  const [containerH, setContainerH] = useState<number>(0);
  const [headerH, setHeaderH] = useState<number>(0);
  const aboutSheetRef = useRef<BottomSheet>(null);
  const newsRef = useRef<BottomSheetModal>(null);
  const version = getVersion();
  const news = whatsNewFor(version);

  const arrayTxtObject = translate('about.copyright');
  let arrayTxt: string[] = [];
  if (typeof arrayTxtObject === 'object') {
    arrayTxt = arrayTxtObject as string[];
  }

  const closeScreen = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [navigation]);

  const aboutSnapPoints = useFullSheetSnapPoints(containerH, headerH);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.bgCanvas,
        paddingTop: 4,
      }}
      onLayout={e => setContainerH(e.nativeEvent.layout.height)}
    >
      <View onLayout={e => setHeaderH(e.nativeEvent.layout.height)}>
        <Header
          title={getZingoName() + ' ' + getZingoVersion()}
          closeScreen={closeScreen}
          backAccessibilityLabel={translate('about.back-acc') as string}
          noBalance={true}
          noSyncingStatus={true}
          noDrawMenu={true}
          noPrivacy={true}
          noUfvkIcon={true}
        />
      </View>
      <AppSheet ref={aboutSheetRef} snapPoints={aboutSnapPoints}>
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          {...edges}
          testID="about.scroll-view"
          bounces={false}
          alwaysBounceVertical={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexDirection: 'column',
            alignItems: 'stretch',
            justifyContent: 'flex-start',
            padding: 20,
          }}
        >
          <FadeText>{arrayTxt[0]}</FadeText>
          <DetailLine
            label={translate('info.zingolib') as string}
            value={zingolibVersion}
          />
          {known?.newer && (
            <View style={{ marginTop: 20, gap: space8 }} testID="about.update">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space8,
                }}
              >
                <Text variant="bodyStrong">
                  {(translate('updates.notice-title') as string)
                    .replace('{version}', known.release.version)
                    .replace('{build}', String(known.release.build))}
                </Text>
                <Tag tone="accent">{translate('updates.new') as string}</Tag>
              </View>
              <FadeText>{translate('updates.notice-text') as string}</FadeText>
              <Button
                testID="about.view-release"
                variant="primary"
                size="small"
                inline
                title={translate('updates.view-release') as string}
                onPress={() => Linking.openURL(known.release.url)}
              />
            </View>
          )}
          {known && !known.newer && (
            <FadeText style={{ marginTop: 20 }} testID="about.latest">
              {(translate('updates.about-latest') as string).replace(
                '{when}',
                Utils.formatDate(known.checkedAt, 'MMM d, h:mm aaa', language),
              )}
            </FadeText>
          )}
          <View style={{ marginTop: 20 }}>
            {arrayTxt.map((txt: string, ind: number) => (
              <View key={txt.substring(0, 10)}>
                {ind !== 0 && (
                  <FadeText style={{ marginBottom: 20 }}>{txt}</FadeText>
                )}
              </View>
            ))}
          </View>
          {news.length > 0 && (
            <Button
              testID="about.whatsnew"
              variant="secondary"
              title={translate('whatsnew.reopen') as string}
              onPress={() => newsRef.current?.present()}
            />
          )}
        </BottomSheetScrollView>
        {fades}
      </AppSheet>
      {news.length > 0 && (
        <WhatsNewSheet
          ref={newsRef}
          version={version}
          items={news}
          onClose={() => newsRef.current?.dismiss()}
        />
      )}
    </View>
  );
};

export default About;
