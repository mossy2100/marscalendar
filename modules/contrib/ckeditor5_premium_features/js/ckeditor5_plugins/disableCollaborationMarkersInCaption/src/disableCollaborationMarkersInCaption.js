/*
 * Copyright (c) 2003-2026, CKSource Holding sp. z o.o. All rights reserved.
 * For licensing, see https://ckeditor.com/legal/ckeditor-oss-license
 */

class DisableCollaborationMarkersInCaption {

  constructor( editor ) {
    this.editor = editor;
  }

  init() {
    this._preventMarkerDowncastInDrupalCaption();
  }

  /**
   * Prevents the data downcast from crashing on markers placed in an image caption.
   *
   * Drupal's `drupalImage` plugin downcasts the image caption to the `data-caption`
   * attribute using a detached view fragment, which is unbound from the mapper
   * right after the caption is converted. Markers (comments, suggestions, revision
   * history attributions) are converted after all the content, so any marker
   * boundary placed in the caption can not be mapped to the view and the
   * `mapping-model-position-view-parent-not-found` error is thrown.
   *
   * Marker boundaries placed in such caption are moved outside the image. Markers
   * which are entirely within the caption are not downcasted, as there is no place
   * for them in the `data-caption` attribute anyway.
   *
   * @see https://github.com/cksource/drupal-ckeditor5/issues/751
   */
  _preventMarkerDowncastInDrupalCaption() {
    const editor = this.editor;

    if ( !editor.plugins.has( 'DrupalImageEditing' ) || !editor.plugins.has( 'ImageUtils' ) ) {
      return;
    }

    const imageUtils = editor.plugins.get( 'ImageUtils' );
    const model = editor.model;
    const dispatcher = editor.data.downcastDispatcher;

    // Returns the caption element containing the position if it has no view mapping.
    const getUnmappedCaption = ( position, mapper ) => {
      for ( const ancestor of position.getAncestors( { parentFirst: true } ) ) {
        if ( ancestor.is( 'element', 'caption' ) && imageUtils.isImage( ancestor.parent ) ) {
          return mapper.toViewElement( ancestor ) ? null : ancestor;
        }
      }

      return null;
    };

    dispatcher.on( 'addMarker', ( evt, data, conversionApi ) => {
      // Per-item conversion is handled only after the whole marker range was not consumed,
      // which never happens for the ranges adjusted below.
      if ( data.item ) {
        return;
      }

      const { start, end } = data.markerRange;
      const startCaption = getUnmappedCaption( start, conversionApi.mapper );
      const endCaption = getUnmappedCaption( end, conversionApi.mapper );

      if ( !startCaption && !endCaption ) {
        return;
      }

      evt.stop();

      // Consume the original range so the dispatcher does not convert it item by item.
      if ( !conversionApi.consumable.consume( data.markerRange, evt.name ) ) {
        return;
      }

      const newStart = startCaption ? model.createPositionAfter( startCaption.parent ) : start;
      const newEnd = endCaption ? model.createPositionBefore( endCaption.parent ) : end;

      if ( !newStart.isBefore( newEnd ) ) {
        return;
      }

      const markerRange = model.createRange( newStart, newEnd );

      conversionApi.consumable.add( markerRange, evt.name );
      dispatcher.fire( evt.name, { markerName: data.markerName, markerRange }, conversionApi );
    }, { priority: 'highest' } );
  }

  afterInit() {
    const editor = this.editor;
    const commentCommand = editor.commands.get( 'addCommentThread' );
    const trackChangesCommand = editor.commands.get( 'trackChanges' );

    editor.set( 'disabledCommands', false );

    const hasCommentsRepository = editor.plugins.has('CommentsRepository');
    const hasTrackChangesEditing = editor.plugins.has('TrackChangesEditing');
    const hasDrupalImage = editor.plugins.has('DrupalImage');

    if ((!hasCommentsRepository && !hasTrackChangesEditing) || !hasDrupalImage) {
      return;
    }

    if (hasTrackChangesEditing) {
      const tcEditing = editor.plugins.get( 'TrackChangesEditing' );
      if (!this.editor.commands.get('toggleImageCaption')) {
        try {
          tcEditing.enableCommand( 'toggleImageCaption', ( executeCommand, options ) => {
            executeCommand( options );
          }, { priority: 'high' } );
        } catch (error) {
          return;
        }
      }
    }

    if (trackChangesCommand) {
      const toggleImageCaptionCommand = this.editor.commands.get('toggleImageCaption');
      trackChangesCommand.on('change:value', (evt, data, value) => {
        if (value) {
          toggleImageCaptionCommand.forceDisabled('drupal-premium-features')
        } else {
          toggleImageCaptionCommand.clearForceDisabled('drupal-premium-features')
        }
      })
    }

    let tcOriginalValue;

    editor.model.document.on( 'change', () => {
      if ( !editor.disabledCommands && trackChangesCommand) {
        tcOriginalValue = trackChangesCommand.value;
      }
    }, { priority: 'highest' } );

    editor.model.document.on( 'change', () => {
      const range = editor.model.document.selection.getFirstRange();
      const ancestor = range.getCommonAncestor();
      if ( ancestor.name === 'caption' ) {
        if (commentCommand) {
          commentCommand.forceDisabled( 'drupal-premium-features' );
        }
        if (trackChangesCommand) {
          trackChangesCommand.value = false;
          trackChangesCommand.forceDisabled( 'drupal-premium-features' );
        }
        editor.set( 'disabledCommands', true );
      } else {
        if ( editor.disabledCommands ) {
          if (commentCommand) {
            commentCommand.clearForceDisabled( 'drupal-premium-features' );
          }
          if (trackChangesCommand) {
            trackChangesCommand.clearForceDisabled('drupal-premium-features');
          }
          editor.set( 'disabledCommands', false );
          if ( tcOriginalValue && trackChangesCommand) {
            trackChangesCommand.value = true;
          }
        }
      }
    }, { priority: 'low' } );
  }
}

export default DisableCollaborationMarkersInCaption;
