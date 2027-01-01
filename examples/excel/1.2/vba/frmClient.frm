VERSION 5.00
Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} frmClient
   Caption         =   "Nouveau client"
   ClientHeight    =   3000
   ClientWidth     =   4500
   Begin MSForms.TextBox txtCode
      Height          =   18
      Left            =   12
      Top             =   18
      Width           =   120
   End
   Begin MSForms.Label lblStatus
      Caption         =   "En attente"
      Height          =   18
      Left            =   12
      Top             =   48
      Width           =   180
   End
   Begin MSForms.CommandButton cmdSave
      Caption         =   "Enregistrer"
      Height          =   24
      Left            =   12
      Top             =   84
      Width           =   90
   End
End
Attribute VB_Name = "frmClient"
Private Sub cmdSave_Click()
    Me.lblStatus.Caption = "Enregistré"
    Me.txtCode.Value = 123
End Sub
